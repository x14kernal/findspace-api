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

  return res.body.data.accessToken as string;
};

// owner + workspace
const setupWorkspace = async () => {
  const { accessToken: ownerToken } = await loginUser('owner');
  const ws = await addWorkspace(ownerToken);
  return { ownerToken, workspaceId: ws.body.data.id as string };
};

describe('GET /admin/workspaces', () => {
  it('admin gets a page of workspaces, with no internal ids', async () => {
    await setupWorkspace();
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminWorkspaces, adminToken).query({
      page: 1,
      limit: 5,
    });

    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.meta.page).toBe(1);
    expect(res.body.meta.limit).toBe(5);
    expect(res.body.meta.total).toBeGreaterThan(0);
    expect(res.body.data[0]).not.toHaveProperty('ownerId');
    expect(res.body.data[0]).not.toHaveProperty('locationId');
  }, 60000);

  it('returns 400 for a bad limit', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminWorkspaces, adminToken).query({ limit: 100 });

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminWorkspaces);

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminWorkspaces, accessToken);

    expect(res.statusCode).toBe(403);
  });
});

describe('GET /admin/workspaces/:workspaceId', () => {
  it('admin gets the workspace of any owner', async () => {
    const { workspaceId } = await setupWorkspace();
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminWorkspace(workspaceId), adminToken);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.id).toBe(workspaceId);
    expect(res.body.data).not.toHaveProperty('ownerId');
    expect(res.body.data).not.toHaveProperty('locationId');
  }, 60000);

  it('returns 404 for an unknown workspace', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminWorkspace(randomUUID()), adminToken);

    expect(res.statusCode).toBe(404);
  });

  it('returns 400 for a bad id', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('get', PATHS.adminWorkspace('abc'), adminToken);

    expect(res.statusCode).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.adminWorkspace(randomUUID()));

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('get', PATHS.adminWorkspace(randomUUID()), accessToken);

    expect(res.statusCode).toBe(403);
  });
});

describe('DELETE /admin/workspaces/:workspaceId', () => {
  it('admin deletes the workspace of any owner', async () => {
    const { workspaceId } = await setupWorkspace();
    const adminToken = await loginAdmin();

    const res = await authed('delete', PATHS.adminWorkspace(workspaceId), adminToken);
    expect(res.statusCode).toBe(200);

    const after = await authed('get', PATHS.adminWorkspace(workspaceId), adminToken);
    expect(after.statusCode).toBe(404);
  }, 60000);

  it('returns 409 when a room has a booking, and keeps the workspace', async () => {
    const { ownerToken, workspaceId } = await setupWorkspace();
    const put = await authed('put', PATHS.workspaceAvailability, ownerToken).send(
      validAvailabilityBody(),
    );
    expect(put.statusCode).toBe(200);
    const room = await addRoom(ownerToken);

    const { accessToken: customerToken } = await loginUser();
    const booking = await authed('post', PATHS.bookings, customerToken).send(
      validBookingBody(room.id),
    );
    if (booking.body.data?.id) trackBooking(booking.body.data.id);
    expect(booking.statusCode).toBe(201);
    const adminToken = await loginAdmin();

    const res = await authed('delete', PATHS.adminWorkspace(workspaceId), adminToken);
    expect(res.statusCode).toBe(409);

    const after = await authed('get', PATHS.adminWorkspace(workspaceId), adminToken);
    expect(after.statusCode).toBe(200);
  }, 60000);

  it('returns 404 for an unknown workspace', async () => {
    const adminToken = await loginAdmin();

    const res = await authed('delete', PATHS.adminWorkspace(randomUUID()), adminToken);

    expect(res.statusCode).toBe(404);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).delete(PATHS.adminWorkspace(randomUUID()));

    expect(res.statusCode).toBe(401);
  });

  it.each(['customer', 'owner'])('returns 403 for a %s', async (role) => {
    const { accessToken } = await loginUser(role);

    const res = await authed('delete', PATHS.adminWorkspace(randomUUID()), accessToken);

    expect(res.statusCode).toBe(403);
  });
});
