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
  findCookie,
  loginUser,
  refreshWith,
  trackBooking,
  trackToken,
  uploadAvatar,
  userWithProfile,
  validAvailabilityBody,
  validBookingBody,
} from '../helpers';
import { redis } from '../../src/database/redis';
import { storage } from '../../src/integrations/storage/storage.client';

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

const userExists = async (id: string) => (await db.orm.public.User.where({ id }).first()) !== null;

describe('DELETE /me', () => {
  it('deletes the account, clears the cookie, and refresh stops working', async () => {
    const user = await loginUser();

    const res = await authed('delete', PATHS.me, user.accessToken);

    expect(res.statusCode).toBe(200);
    expect(findCookie(res.headers['set-cookie'], 'refreshToken')).toContain('1970');
    expect(await userExists(user.id)).toBe(false);
    expect((await refreshWith(user.refreshToken)).statusCode).toBe(401);
  }, 60000);

  it('removes the avatar file from storage', async () => {
    const { accessToken } = await userWithProfile();
    const upload = await uploadAvatar(accessToken);
    expect(upload.statusCode).toBe(200);
    vi.clearAllMocks();

    const res = await authed('delete', PATHS.me, accessToken);

    expect(res.statusCode).toBe(200);
    expect(storage.remove).toHaveBeenCalledTimes(1);
  }, 60000);

  it('returns 409 when the user owns a workspace', async () => {
    const owner = await loginUser('owner');
    await addWorkspace(owner.accessToken);

    const res = await authed('delete', PATHS.me, owner.accessToken);

    expect(res.statusCode).toBe(409);
    expect(await userExists(owner.id)).toBe(true);
  }, 60000);

  it('returns 409 when the user has a booking', async () => {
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

    const res = await authed('delete', PATHS.me, customer.accessToken);

    expect(res.statusCode).toBe(409);
    expect(await userExists(customer.id)).toBe(true);
  }, 60000);

  it('returns 403 for an admin', async () => {
    const user = await loginUser();
    await db.orm.public.User.where({ id: user.id }).update({ role: 'admin' });
    const login = await request(app)
      .post(PATHS.login)
      .send({ email: user.email, password: '12345678' });
    expect(login.statusCode).toBe(200);
    trackToken(cookieValue(login.headers['set-cookie'], 'refreshToken'));

    const res = await authed('delete', PATHS.me, login.body.data.accessToken);

    expect(res.statusCode).toBe(403);
    expect(await userExists(user.id)).toBe(true);
  }, 60000);

  it('returns 401 without a token', async () => {
    const res = await request(app).delete(PATHS.me);

    expect(res.statusCode).toBe(401);
  });
});
