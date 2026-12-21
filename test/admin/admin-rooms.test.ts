import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { db } from '../../src/prisma/db';
import { PATHS } from '../constants';
import {
  addRoom,
  addWorkspace,
  authed,
  cleanup,
  cookieValue,
  loginUser,
  trackBooking,
  trackToken,
  validAvailabilityBody,
  validBookingBody,
} from '../helpers';
import { redis } from '../../src/database/redis';

beforeAll(async () => {
  await redis.connect();
});
afterAll(async () => {
  await cleanup();
  await redis.quit();
}, 30000);

// make a user, change the role in the database, then log in again
const loginAdmin = async () => {
  const user = await loginUser();
  await db.orm.public.User.where({ id: user.id }).update({ role: 'admin' });

  const res = await request(app)
    .post(PATHS.login)
    .send({ email: user.email, password: '12345678' });
  expect(res.statusCode).toBe(200);
  trackToken(cookieValue(res.headers['set-cookie'], 'refreshToken'));

  return res.body.data.accessToken as string;
};

// owner + open workspace + one room
const setupRoom = async () => {
  const { accessToken: ownerToken } = await loginUser('owner');
  await addWorkspace(ownerToken);
  const put = await authed('put', PATHS.workspaceAvailability, ownerToken).send(
    validAvailabilityBody(),
  );
  expect(put.statusCode).toBe(200);
  const room = await addRoom(ownerToken);
  return { ownerToken, room };
};

describe('GET /admin/rooms', () => {
  it('admin gets a page of rooms, with no internal ids', async () => {
    await setupRoom();
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminRooms, adminToken).query({ page: 1, limit: 5 });

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.meta.page).toBe(1);
    expect(res.body.meta.limit).toBe(5);
    expect(res.body.meta.total).toBeGreaterThan(0);
    expect(res.body.data[0]).not.toHaveProperty('ownerId');
    expect(res.body.data[0]).not.toHaveProperty('workspaceId');
  }, 60000);

  it('returns 400 for a bad limit', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminRooms, adminToken).query({ limit: 100 });

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminRooms);

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminRooms, accessToken);

    expect(res.statusCode).toBe(403);
  });
});

describe('GET /admin/rooms/:roomId', () => {
  it('admin gets the room of any owner', async () => {
    const { room } = await setupRoom();
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminRoom(room.id), adminToken);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.id).toBe(room.id);
    expect(res.body.data).not.toHaveProperty('ownerId');
    expect(res.body.data).not.toHaveProperty('workspaceId');
  }, 60000);

  it('returns 404 for an unknown room', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminRoom(randomUUID()), adminToken);

    expect(res.statusCode).toBe(404);
  });

  it('returns 400 for a bad id', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminRoom('abc'), adminToken);

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminRoom(randomUUID()));

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminRoom(randomUUID()), accessToken);

    expect(res.statusCode).toBe(403);
  });
});

describe('DELETE /admin/rooms/:roomId', () => {
  it('admin deletes the room of any owner', async () => {
    const { room } = await setupRoom();
    const adminToken = await loginAdmin();

    const res = await authed('delete', PATHS.adminRoom(room.id), adminToken);
    expect(res.statusCode).toBe(200);

    const after = await authed('get', PATHS.adminRoom(room.id), adminToken);
    expect(after.statusCode).toBe(404);
  }, 60000);

  it('returns 409 when the room has a booking, and keeps the room', async () => {
    const { room } = await setupRoom();
    const { accessToken: customerToken } = await loginUser();
    const booking = await authed('post', PATHS.bookings, customerToken).send(
      validBookingBody(room.id),
    );
    if (booking.body.data?.id) trackBooking(booking.body.data.id);
    expect(booking.statusCode).toBe(201);
    const adminToken = await loginAdmin();

    const res = await authed('delete', PATHS.adminRoom(room.id), adminToken);
    expect(res.statusCode).toBe(409);

    const after = await authed('get', PATHS.adminRoom(room.id), adminToken);
    expect(after.statusCode).toBe(200);
  }, 60000);

  it('returns 404 for an unknown room', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('delete', PATHS.adminRoom(randomUUID()), adminToken);

    expect(res.statusCode).toBe(404);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).delete(PATHS.adminRoom(randomUUID()));

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('delete', PATHS.adminRoom(randomUUID()), accessToken);

    expect(res.statusCode).toBe(403);
  });
});
