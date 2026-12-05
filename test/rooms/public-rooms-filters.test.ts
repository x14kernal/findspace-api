import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { PATHS } from '../constants';
import { addRoom, addWorkspace, authed, cleanup, loginUser } from '../helpers';
import { redis } from '../../src/database/redis';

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
