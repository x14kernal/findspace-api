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

// owner + open workspace + room, and one customer booking
const setupBooking = async () => {
  const { accessToken: ownerToken } = await loginUser('owner');
  await addWorkspace(ownerToken);
  const put = await authed('put', PATHS.workspaceAvailability, ownerToken).send(
    validAvailabilityBody(),
  );
  expect(put.statusCode).toBe(200);
  const room = await addRoom(ownerToken);

  const { accessToken: customerToken } = await loginUser();
  const res = await authed('post', PATHS.bookings, customerToken).send(validBookingBody(room.id));
  if (res.body.data?.id) trackBooking(res.body.data.id);
  expect(res.statusCode).toBe(201);

  return { room, booking: res.body.data };
};

describe('GET /admin/bookings', () => {
  it('admin gets a page of bookings', async () => {
    await setupBooking();
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminBookings, adminToken).query({ page: 1, limit: 5 });

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.meta.page).toBe(1);
    expect(res.body.meta.limit).toBe(5);
    expect(res.body.meta.total).toBeGreaterThan(0);
    expect(res.body.data[0]).not.toHaveProperty('userId');
    expect(res.body.data[0]).not.toHaveProperty('cancelledById');
  }, 60000);

  it('returns 400 for a bad limit', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminBookings, adminToken).query({ limit: 100 });

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminBookings);

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminBookings, accessToken);

    expect(res.statusCode).toBe(403);
  });
});

describe('GET /admin/bookings/:bookingId', () => {
  it('admin gets any booking, with the room name and code', async () => {
    const { room, booking } = await setupBooking();
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminBooking(booking.id), adminToken);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.id).toBe(booking.id);
    expect(res.body.data.roomId).toBe(room.id);
    expect(res.body.data.roomCode).toBe(room.code);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data).not.toHaveProperty('userId');
    expect(res.body.data).not.toHaveProperty('cancelledById');
  }, 60000);

  it('returns 404 for an unknown booking', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminBooking(randomUUID()), adminToken);

    expect(res.statusCode).toBe(404);
  });

  it('returns 400 for a bad id', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminBooking('abc'), adminToken);

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminBooking(randomUUID()));

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminBooking(randomUUID()), accessToken);

    expect(res.statusCode).toBe(403);
  });
});
