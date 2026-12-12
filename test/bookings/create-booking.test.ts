import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PATHS } from '../constants';
import { ERROR_CODES, SUCCESS_CODES } from '../../src/i18n';
import {
  authed,
  cleanup,
  loginUser,
  ownerWithRoom,
  trackBooking,
  validBookingBody,
} from '../helpers';
import { redis } from '../../src/database/redis';

beforeAll(() => redis.connect());
afterAll(async () => {
  await cleanup();
  await redis.quit();
}, 30000);

const book = (token: string, roomId: string, overrides = {}) =>
  authed('post', PATHS.bookings, token).send(validBookingBody(roomId, overrides));

describe('POST /bookings', () => {
  it('creates a pending booking that expires later', async () => {
    const { roomId } = await ownerWithRoom();
    const customer = await loginUser('customer');

    const res = await book(customer.accessToken, roomId);
    if (res.body.data?.id) trackBooking(res.body.data.id);

    expect(res.statusCode).toBe(201);
    expect(res.body.code).toBe(SUCCESS_CODES.BOOKING_CREATED);
    expect(res.body.data).toMatchObject({
      roomId,
      date: '2099-01-01',
      startAt: '10:00',
      status: 'pending',
    });
    expect(new Date(res.body.data.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(res.body.data).not.toHaveProperty('userId');
  });

  it('returns 404 for an unknown room', async () => {
    const customer = await loginUser('customer');

    const res = await book(customer.accessToken, randomUUID());

    expect(res.statusCode).toBe(404);
    expect(res.body.error.code).toBe(ERROR_CODES.ROOM_NOT_FOUND);
  });

  it('returns 400 for a bad date', async () => {
    const { roomId } = await ownerWithRoom();
    const customer = await loginUser('customer');

    const res = await book(customer.accessToken, roomId, { date: 'banana' });

    expect(res.statusCode).toBe(400);
  });

  it('returns 403 for an owner', async () => {
    const { accessToken, roomId } = await ownerWithRoom();

    const res = await book(accessToken, roomId);

    expect(res.statusCode).toBe(403);
  });
});
