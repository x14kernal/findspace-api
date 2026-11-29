import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { PATHS } from '../constants';
import {
  addRoom,
  addWorkspace,
  authed,
  cleanup,
  loginUser,
  validAvailabilityBody,
} from '../helpers';
import { redis } from '../../src/database/redis';
import { db } from '../../src/prisma/db';

beforeAll(() => redis.connect());
afterAll(async () => {
  await cleanup();
  await redis.quit();
}, 30000);

describe('GET /owner/rooms/:roomId (details)', () => {
  it('returns the room with hours, upcoming blocked times and features', async () => {
    const { accessToken } = await loginUser('owner');
    await addWorkspace(accessToken);
    await authed('put', PATHS.workspaceAvailability, accessToken).send(validAvailabilityBody());
    const room = await addRoom(accessToken);

    const features = await request(app).get(PATHS.features);
    const featureId = features.body.data[0].id as string;

    await authed('put', PATHS.roomAvailability(room.id), accessToken).send({
      availabilities: [{ dayOfWeek: '1', startAt: '10:00', endAt: '14:00' }],
    });
    await authed('put', PATHS.roomFeatures(room.id), accessToken).send({
      features: [{ featureId, featureDetails: '100 Mbps' }],
    });
    await authed('post', PATHS.roomUnavailability(room.id), accessToken).send({
      dayDate: '2099-01-01',
      startAt: '10:00',
      endAt: '12:00',
    });

    const res = await authed('get', PATHS.room(room.id), accessToken);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.code).toBe(room.code);
    expect(res.body.data.availabilities).toEqual([
      { dayOfWeek: '1', startAt: '10:00', endAt: '14:00' },
    ]);
    expect(res.body.data.unavailabilities).toHaveLength(1);
    expect(res.body.data.features).toHaveLength(1);
    expect(res.body.data.features[0].featureDetails).toBe('100 Mbps');
  });

  it('does not return a past blocked time', async () => {
    const { accessToken } = await loginUser('owner');
    await addWorkspace(accessToken);
    const room = await addRoom(accessToken);

    // the API rejects past dates, so we insert the row with the database
    await db.orm.public.RoomUnavailability.create({
      roomId: room.id,
      dayDate: '2000-01-01',
      startAt: '10:00',
      endAt: '12:00',
    });

    const res = await authed('get', PATHS.room(room.id), accessToken);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.unavailabilities).toEqual([]);
  });
});
