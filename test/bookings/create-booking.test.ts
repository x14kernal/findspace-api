import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PATHS } from '../constants';
import { ERROR_CODES, SUCCESS_CODES } from '../../src/i18n';
import {
  addRoom,
  addWorkspace,
  authed,
  cleanup,
  loginUser,
  ownerWithRoom,
  trackBooking,
  validAvailabilityBody,
  validBookingBody,
} from '../helpers';
import { redis } from '../../src/database/redis';

beforeAll(() => redis.connect());
afterAll(async () => {
  await cleanup();
  await redis.quit();
}, 30000);

// owner + workspace open Monday and Tuesday 09:00-17:00 + one room
const ownerWithOpenRoom = async () => {
  const { accessToken } = await loginUser('owner');
  await addWorkspace(accessToken);
  await authed('put', PATHS.workspaceAvailability, accessToken).send(validAvailabilityBody());
  const room = await addRoom(accessToken);
  return { accessToken, roomId: room.id as string };
};

const book = (token: string, roomId: string, overrides = {}) =>
  authed('post', PATHS.bookings, token).send(validBookingBody(roomId, overrides));

describe('POST /bookings', () => {
  it('creates a booking for the last hour of the day', async () => {
    const { roomId } = await ownerWithOpenRoom();
    const customer = await loginUser('customer');

    const res = await book(customer.accessToken, roomId, { startAt: '16:00' });
    if (res.body.data?.id) trackBooking(res.body.data.id);

    expect(res.statusCode).toBe(201);
    expect(res.body.code).toBe(SUCCESS_CODES.BOOKING_CREATED);
    expect(res.body.data).toMatchObject({
      roomId,
      date: '2099-01-05',
      startAt: '16:00',
      status: 'pending',
    });
    expect(new Date(res.body.data.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(res.body.data).not.toHaveProperty('userId');
  });

  it.each(['08:00', '17:00'])(
    'returns 400 when %s is outside the opening hours',
    async (startAt) => {
      const { roomId } = await ownerWithOpenRoom();
      const customer = await loginUser('customer');

      const res = await book(customer.accessToken, roomId, { startAt });

      expect(res.statusCode).toBe(400);
      expect(res.body.error.code).toBe(ERROR_CODES.BOOKING_OUTSIDE_OPENING_HOURS);
    },
  );

  it('returns 400 on a closed day', async () => {
    const { roomId } = await ownerWithOpenRoom();
    const customer = await loginUser('customer');

    // 2099-01-01 is a Thursday
    const res = await book(customer.accessToken, roomId, { date: '2099-01-01' });

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.BOOKING_ROOM_UNAVAILABLE);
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

  it('returns 400 when the start time is not on the hour', async () => {
    const { roomId } = await ownerWithRoom();
    const customer = await loginUser('customer');

    const res = await book(customer.accessToken, roomId, { startAt: '10:30' });

    expect(res.statusCode).toBe(400);
  });

  it('returns 400 when the booking is in the past', async () => {
    const { roomId } = await ownerWithRoom();
    const customer = await loginUser('customer');

    const res = await book(customer.accessToken, roomId, { date: '2000-01-01' });

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe(ERROR_CODES.BOOKING_TIME_IN_PAST);
  });
});
