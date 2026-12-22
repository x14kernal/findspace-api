import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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

vi.mock('../../src/integrations/storage/storage.client', () => ({
  storage: {
    upload: vi.fn(),
    remove: vi.fn(),
    getPublicUrl: (key: string) => 'https://files.test/' + key,
    getKeyFromUrl: (url: string) => url.replace('https://files.test/', ''),
  },
}));

beforeAll(async () => {
  await redis.connect();
});
beforeEach(() => vi.clearAllMocks());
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

  return { token: res.body.data.accessToken as string, id: user.id };
};

describe('GET /admin/users', () => {
  it('admin gets a page of users, with no secrets', async () => {
    await loginUser();
    const admin = await loginAdmin();

    const res = await authed('get', PATHS.adminUsers, admin.token).query({ page: 1, limit: 5 });

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.meta.page).toBe(1);
    expect(res.body.meta.limit).toBe(5);
    expect(res.body.meta.total).toBeGreaterThan(0);
    expect(res.body.data[0]).toHaveProperty('id');
    expect(res.body.data[0]).not.toHaveProperty('passwordHash');
  }, 60000);

  it('returns 400 for a bad limit', async () => {
    const admin = await loginAdmin();

    const res = await authed('get', PATHS.adminUsers, admin.token).query({ limit: 100 });

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminUsers);

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminUsers, accessToken);

    expect(res.statusCode).toBe(403);
  });
});

describe('GET /admin/users/:userId', () => {
  it('admin gets any user, with no secrets', async () => {
    const customer = await loginUser();
    const admin = await loginAdmin();

    const res = await authed('get', PATHS.adminUser(customer.id), admin.token);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.id).toBe(customer.id);
    expect(res.body.data.email).toBe(customer.email);
    expect(res.body.data).not.toHaveProperty('passwordHash');
  }, 60000);

  it('returns 404 for an unknown user', async () => {
    const admin = await loginAdmin();

    const res = await authed('get', PATHS.adminUser(randomUUID()), admin.token);

    expect(res.statusCode).toBe(404);
  });

  it('returns 400 for a bad id', async () => {
    const admin = await loginAdmin();

    const res = await authed('get', PATHS.adminUser('abc'), admin.token);

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminUser(randomUUID()));

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminUser(randomUUID()), accessToken);

    expect(res.statusCode).toBe(403);
  });
});

describe('DELETE /admin/users/:userId', () => {
  it('admin deletes a customer, and then the user is gone', async () => {
    const customer = await loginUser();
    const admin = await loginAdmin();

    const res = await authed('delete', PATHS.adminUser(customer.id), admin.token);
    expect(res.statusCode).toBe(200);

    const after = await authed('get', PATHS.adminUser(customer.id), admin.token);
    expect(after.statusCode).toBe(404);
  }, 60000);

  it('returns 400 when the admin deletes himself', async () => {
    const admin = await loginAdmin();

    const res = await authed('delete', PATHS.adminUser(admin.id), admin.token);

    expect(res.statusCode).toBe(400);
  });

  it('returns 403 when the admin deletes another admin', async () => {
    const admin = await loginAdmin();
    const otherAdmin = await loginAdmin();

    const res = await authed('delete', PATHS.adminUser(otherAdmin.id), admin.token);
    expect(res.statusCode).toBe(403);

    const after = await authed('get', PATHS.adminUser(otherAdmin.id), admin.token);
    expect(after.statusCode).toBe(200);
  }, 60000);

  it('returns 409 when the user owns a workspace, and keeps the user', async () => {
    const { accessToken: ownerToken, id: ownerId } = await loginUser('owner');
    await addWorkspace(ownerToken);
    const admin = await loginAdmin();

    const res = await authed('delete', PATHS.adminUser(ownerId), admin.token);
    expect(res.statusCode).toBe(409);

    const after = await authed('get', PATHS.adminUser(ownerId), admin.token);
    expect(after.statusCode).toBe(200);
  }, 60000);

  it('returns 409 when the user has bookings, and keeps the user', async () => {
    const { accessToken: ownerToken } = await loginUser('owner');
    await addWorkspace(ownerToken);
    const put = await authed('put', PATHS.workspaceAvailability, ownerToken).send(
      validAvailabilityBody(),
    );
    expect(put.statusCode).toBe(200);
    const room = await addRoom(ownerToken);

    const customer = await loginUser();
    const booking = await authed('post', PATHS.bookings, customer.accessToken).send(
      validBookingBody(room.id),
    );
    if (booking.body.data?.id) trackBooking(booking.body.data.id);
    expect(booking.statusCode).toBe(201);
    const admin = await loginAdmin();

    const res = await authed('delete', PATHS.adminUser(customer.id), admin.token);
    expect(res.statusCode).toBe(409);

    const after = await authed('get', PATHS.adminUser(customer.id), admin.token);
    expect(after.statusCode).toBe(200);
  }, 60000);

  it('returns 404 for an unknown user', async () => {
    const admin = await loginAdmin();

    const res = await authed('delete', PATHS.adminUser(randomUUID()), admin.token);

    expect(res.statusCode).toBe(404);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).delete(PATHS.adminUser(randomUUID()));

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('delete', PATHS.adminUser(randomUUID()), accessToken);

    expect(res.statusCode).toBe(403);
  });
});
