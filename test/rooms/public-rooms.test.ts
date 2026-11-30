import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { PATHS } from '../constants';
import { ERROR_CODES, SUCCESS_CODES } from '../../src/i18n';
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

// owner + workspace open Monday and Tuesday 09:00-17:00 + one room
const ownerWithRoom = async () => {
  const { accessToken } = await loginUser('owner');
  await addWorkspace(accessToken);
  await authed('put', PATHS.workspaceAvailability, accessToken).send(validAvailabilityBody());
  const room = await addRoom(accessToken);
  return { accessToken, roomId: room.id as string };
};

describe('GET /rooms', () => {
  it('returns a page without a token, with no private fields', async () => {
    await ownerWithRoom();

    const res = await request(app).get(`${PATHS.publicRooms}?limit=1`);

    expect(res.statusCode).toBe(200);
    expect(res.body.code).toBe(SUCCESS_CODES.ROOMS_FETCHED);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({ page: 1, limit: 1, total: expect.any(Number) });
    expect(res.body.data[0]).not.toHaveProperty('workspaceId');
    expect(res.body.data[0]).not.toHaveProperty('ownerId');
    expect(res.body.data[0].location.country.iso2Code).toEqual(expect.any(String));
  });

  it('returns 400 for a bad limit', async () => {
    const res = await request(app).get(`${PATHS.publicRooms}?limit=500`);

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });
});

describe('GET /rooms/:roomId', () => {
  it('returns the details, with the workspace hours when the room has none', async () => {
    const { roomId } = await ownerWithRoom();

    const res = await request(app).get(PATHS.publicRoom(roomId));

    expect(res.statusCode).toBe(200);
    expect(res.body.code).toBe(SUCCESS_CODES.ROOM_FETCHED);
    expect(res.body.data.openingHours).toEqual([
      { dayOfWeek: '1', startAt: '09:00', endAt: '17:00' },
      { dayOfWeek: '2', startAt: '09:00', endAt: '17:00' },
    ]);
    expect(res.body.data.workspace.timezone).toEqual(expect.any(String));
    expect(res.body.data).not.toHaveProperty('workspaceId');
  });

  it('returns the room own hours when it has them', async () => {
    const { accessToken, roomId } = await ownerWithRoom();
    await authed('put', PATHS.roomAvailability(roomId), accessToken).send({
      availabilities: [{ dayOfWeek: '1', startAt: '10:00', endAt: '14:00' }],
    });

    const res = await request(app).get(PATHS.publicRoom(roomId));

    expect(res.body.data.openingHours).toEqual([
      { dayOfWeek: '1', startAt: '10:00', endAt: '14:00' },
    ]);
  });

  it('returns 404 for an unknown room', async () => {
    const res = await request(app).get(PATHS.publicRoom(randomUUID()));

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.ROOM_NOT_FOUND);
  });

  it('returns 404 for a room of an inactive workspace', async () => {
    const { accessToken, roomId } = await ownerWithRoom();
    const workspace = await authed('get', PATHS.workspace, accessToken);

    // no endpoint changes the status, so we use the database
    await db.orm.public.Workspace.where({ id: workspace.body.data.id }).update({
      status: 'inactive',
    });

    const res = await request(app).get(PATHS.publicRoom(roomId));

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.ROOM_NOT_FOUND);
  });
});
