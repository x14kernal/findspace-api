import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { PATHS } from '../constants';
import {
  addRoom,
  addWorkspace,
  authed,
  cleanup,
  loginUser,
  makePng,
  trackBooking,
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

describe('DELETE /owner/workspace', () => {
  it('deletes the workspace and its rooms', async () => {
    const { accessToken } = await loginUser('owner');
    await addWorkspace(accessToken);
    const room = await addRoom(accessToken);

    const res = await authed('delete', PATHS.workspace, accessToken);
    expect(res.statusCode).toBe(200);

    const workspace = await authed('get', PATHS.workspace, accessToken);
    expect(workspace.statusCode).toBe(404);

    const publicRoom = await request(app).get(PATHS.publicRoom(room.id));
    expect(publicRoom.statusCode).toBe(404);
  });

  it('returns 404 when the owner has no workspace', async () => {
    const { accessToken } = await loginUser('owner');

    const res = await authed('delete', PATHS.workspace, accessToken);

    expect(res.statusCode).toBe(404);
  });

  it('returns 409 when a room has a booking, and keeps the workspace', async () => {
    const { accessToken: ownerToken } = await loginUser('owner');
    await addWorkspace(ownerToken);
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

    const res = await authed('delete', PATHS.workspace, ownerToken);
    expect(res.statusCode).toBe(409);

    const workspace = await authed('get', PATHS.workspace, ownerToken);
    expect(workspace.statusCode).toBe(200);
  }, 60000);

  it('removes the image files from storage', async () => {
    const { accessToken } = await loginUser('owner');
    await addWorkspace(accessToken);
    const upload = await authed('post', PATHS.workspaceImages, accessToken).attach(
      'image',
      await makePng(10, 10),
      { filename: 'a.png', contentType: 'image/png' },
    );
    expect(upload.statusCode).toBe(201);
    vi.clearAllMocks();

    const res = await authed('delete', PATHS.workspace, accessToken);

    expect(res.statusCode).toBe(200);
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('does not touch another owner workspace', async () => {
    const { accessToken: tokenA } = await loginUser('owner');
    await addWorkspace(tokenA);
    const { accessToken: tokenB } = await loginUser('owner');
    await addWorkspace(tokenB);

    const res = await authed('delete', PATHS.workspace, tokenA);
    expect(res.statusCode).toBe(200);

    const other = await authed('get', PATHS.workspace, tokenB);
    expect(other.statusCode).toBe(200);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).delete(PATHS.workspace);

    expect(res.statusCode).toBe(401);
  });

  it('returns 403 for a customer', async () => {
    const { accessToken } = await loginUser();

    const res = await authed('delete', PATHS.workspace, accessToken);

    expect(res.statusCode).toBe(403);
  });
});
