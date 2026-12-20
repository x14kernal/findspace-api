import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { PATHS } from '../constants';
import {
  validAvailabilityBody,
  addRoom,
  addWorkspace,
  authed,
  cleanup,
  loginUser,
  trackBooking,
  validBookingBody,
  addUnavailability,
} from '../helpers';
import { redis } from '../../src/database/redis';
import { db } from '../../src/prisma/db';

let features: { id: string; slug: string }[] = [];
const feature = (index: number) => {
  const item = features[index];
  if (!item) throw new Error('Not enough features. Run: pnpm run seed:features:test');
  return item;
};

beforeAll(async () => {
  await redis.connect();
  const res = await request(app).get(PATHS.features);
  features = res.body.data;
});
afterAll(async () => {
  await cleanup();
  await redis.quit();
}, 30000);

// owner + workspace (country EG) + room A (small, cheap) + room B (big, expensive, 2 features).
// Every call makes a new unique word, so only this test's rooms match it.
const setup = async () => {
  const word = `ftest${randomUUID().slice(0, 8)}`;
  const nameA = `${word} small`;
  const nameB = `${word} big`;

  const { accessToken } = await loginUser('owner');
  await addWorkspace(accessToken);
  await addRoom(accessToken, { name: nameA, capacity: 2, pricePerHour: '10.00' });
  const roomB = await addRoom(accessToken, { name: nameB, capacity: 10, pricePerHour: '50.00' });

  const put = await authed('put', PATHS.roomFeatures(roomB.id), accessToken).send({
    features: [{ featureId: feature(0).id }, { featureId: feature(1).id }],
  });
  expect(put.statusCode).toBe(200);

  return { word, nameA, nameB };
};

const getRooms = (query: Record<string, string | number>) =>
  request(app).get(PATHS.publicRooms).query(query);

const names = (res: { body: { data: { name: string }[] } }) =>
  res.body.data.map((room) => room.name);

describe('GET /rooms filters', () => {
  it('search finds the rooms, ignores case', async () => {
    const { word, nameA, nameB } = await setup();

    const res = await getRooms({ search: word.toUpperCase() });

    expect(res.statusCode).toBe(200);
    expect(names(res).sort()).toEqual([nameA, nameB].sort());
  });

  it('search does not treat % as a wildcard', async () => {
    const { word } = await setup();

    const res = await getRooms({ search: `${word}%` });

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('capacity shows only rooms that fit enough people', async () => {
    const { word, nameB } = await setup();

    const res = await getRooms({ search: word, capacity: 5 });

    expect(res.statusCode).toBe(200);
    expect(names(res)).toEqual([nameB]);
  });

  it('country filters rooms, and the code can be in small letters', async () => {
    const { word } = await setup();

    const eg = await getRooms({ search: word, country: 'eg' });
    expect(eg.statusCode).toBe(200);
    expect(eg.body.data).toHaveLength(2);

    const jp = await getRooms({ search: word, country: 'JP' });
    expect(jp.statusCode).toBe(200);
    expect(jp.body.data).toHaveLength(0);
  });

  it('features: the room must have ALL of them', async () => {
    const { word, nameB } = await setup();

    const one = await getRooms({ search: word, features: feature(0).slug });
    expect(names(one)).toEqual([nameB]);

    const both = await getRooms({
      search: word,
      features: `${feature(0).slug},${feature(1).slug}`,
    });
    expect(names(both)).toEqual([nameB]);

    // room B does not have the third feature
    const missing = await getRooms({
      search: word,
      features: `${feature(0).slug},${feature(2).slug}`,
    });
    expect(missing.statusCode).toBe(200);
    expect(missing.body.data).toHaveLength(0);
  });

  it('an unknown feature slug gives an empty list, not an error', async () => {
    const { word } = await setup();

    const res = await getRooms({ search: word, features: 'no-such-feature' });

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('sorts by price', async () => {
    const { word, nameA, nameB } = await setup();

    const asc = await getRooms({ search: word, sort: 'price_asc' });
    expect(names(asc)).toEqual([nameA, nameB]);

    const desc = await getRooms({ search: word, sort: 'price_desc' });
    expect(names(desc)).toEqual([nameB, nameA]);
  });

  it('two filters work together, and total follows the filters', async () => {
    const { word, nameB } = await setup();

    const all = await getRooms({ search: word });
    expect(all.body.meta.total).toBe(2);

    const filtered = await getRooms({ search: word, capacity: 5, features: feature(0).slug });
    expect(names(filtered)).toEqual([nameB]);
    expect(filtered.body.meta.total).toBe(1);
  });

  it.each([{ capacity: 0 }, { sort: 'wrong' }, { country: 'EGY' }])(
    'returns 400 for a bad value %o',
    async (query) => {
      const res = await getRooms(query);

      expect(res.statusCode).toBe(400);
    },
  );
});

// ---- date + start_at filter ----
const MONDAY = '2099-01-05';
const THURSDAY = '2099-01-01'; // closed day in the default hours

// owner + workspace open Mon/Tue 09:00-17:00 + one room with a unique word
const setupOpen = async () => {
  const word = `dtest${randomUUID().slice(0, 8)}`;
  const { accessToken } = await loginUser('owner');
  await addWorkspace(accessToken);
  const put = await authed('put', PATHS.workspaceAvailability, accessToken).send(
    validAvailabilityBody(),
  );
  expect(put.statusCode).toBe(200);
  const room = await addRoom(accessToken, { name: `${word} room` });
  return { word, token: accessToken, room };
};

const bookRoom = async (roomId: string, startAt = '10:00') => {
  const { accessToken } = await loginUser();
  const res = await authed('post', PATHS.bookings, accessToken).send(
    validBookingBody(roomId, { startAt }),
  );
  if (res.body.data?.id) trackBooking(res.body.data.id);
  expect(res.statusCode).toBe(201);
  return { id: res.body.data.id as string, token: accessToken };
};

const freeAt = (word: string, date: string, start_at: string) =>
  getRooms({ search: word, date, start_at });

describe('GET /rooms?date&start_at', () => {
  it('shows a room that has no booking', async () => {
    const { word, room } = await setupOpen();

    const res = await freeAt(word, MONDAY, '10:00');

    expect(res.statusCode).toBe(200);
    expect(names(res)).toEqual([room.name]);
  }, 60000);

  it('hides a booked hour, but other hours still show', async () => {
    const { word, room } = await setupOpen();
    await bookRoom(room.id, '10:00');

    const booked = await freeAt(word, MONDAY, '10:00');
    expect(booked.body.data).toHaveLength(0);

    const other = await freeAt(word, MONDAY, '11:00');
    expect(names(other)).toEqual([room.name]);
  }, 60000);

  it('shows the room again after the booking is cancelled', async () => {
    const { word, room } = await setupOpen();
    const booking = await bookRoom(room.id, '10:00');
    const cancel = await authed('patch', PATHS.cancelBooking(booking.id), booking.token);
    expect(cancel.statusCode).toBe(200);

    const res = await freeAt(word, MONDAY, '10:00');

    expect(names(res)).toEqual([room.name]);
  }, 60000);

  it('shows the room when the pending booking is expired', async () => {
    const { word, room } = await setupOpen();
    const booking = await bookRoom(room.id, '10:00');
    await db.orm.public.Booking.where({ id: booking.id }).update({
      expiresAt: new Date(Date.now() - 60_000),
    });

    const res = await freeAt(word, MONDAY, '10:00');

    expect(names(res)).toEqual([room.name]);
  }, 60000);

  it('hides the room on a closed day', async () => {
    const { word } = await setupOpen();

    const res = await freeAt(word, THURSDAY, '10:00');

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('the full hour must fit the opening hours', async () => {
    const { word, room } = await setupOpen();

    const fits = await freeAt(word, MONDAY, '16:00');
    expect(names(fits)).toEqual([room.name]);

    const tooLate = await freeAt(word, MONDAY, '17:00');
    expect(tooLate.body.data).toHaveLength(0);

    const tooEarly = await freeAt(word, MONDAY, '08:00');
    expect(tooEarly.body.data).toHaveLength(0);
  });

  it('hides a blocked hour, but a touching hour still shows', async () => {
    const { word, token, room } = await setupOpen();
    await addUnavailability(token, room.id, {
      dayDate: MONDAY,
      startAt: '10:00',
      endAt: '12:00',
    });

    const blocked = await freeAt(word, MONDAY, '11:00');
    expect(blocked.body.data).toHaveLength(0);

    const touching = await freeAt(word, MONDAY, '12:00');
    expect(names(touching)).toEqual([room.name]);
  });

  it.each([
    { date: MONDAY },
    { start_at: '10:00' },
    { date: MONDAY, start_at: '10:30' },
    { date: '2000-01-01', start_at: '10:00' },
  ])('returns 400 for a bad value %o', async (query) => {
    const res = await getRooms(query);

    expect(res.statusCode).toBe(400);
  });
});
