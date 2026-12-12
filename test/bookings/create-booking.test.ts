import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PATHS } from '../constants';
import { ERROR_CODES, SUCCESS_CODES } from '../../src/i18n';
import {
  addRoom,
  addUnavailability,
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
import { db } from '../../src/prisma/db';
import { bookingsRepository } from '../../src/modules/bookings/bookings.repository';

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

// books, and tracks the booking so cleanup can delete it
const bookAndTrack = async (token: string, roomId: string, overrides = {}) => {
  const res = await book(token, roomId, overrides);
  if (res.body.data?.id) trackBooking(res.body.data.id);
  return res;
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

  it('returns 409 when the slot is already booked', async () => {
    const { roomId } = await ownerWithOpenRoom();
    const a = await loginUser('customer');
    const b = await loginUser('customer');

    const first = await bookAndTrack(a.accessToken, roomId);
    const second = await bookAndTrack(b.accessToken, roomId);

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(409);
    expect(second.body.error.code).toBe(ERROR_CODES.BOOKING_SLOT_TAKEN);
  });

  it('allows a different hour in the same room', async () => {
    const { roomId } = await ownerWithOpenRoom();
    const customer = await loginUser('customer');

    const first = await bookAndTrack(customer.accessToken, roomId, { startAt: '10:00' });
    const second = await bookAndTrack(customer.accessToken, roomId, { startAt: '11:00' });

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
  });

  it('a cancelled booking frees the slot', async () => {
    const { roomId } = await ownerWithOpenRoom();
    const a = await loginUser('customer');
    const b = await loginUser('customer');
    const first = await bookAndTrack(a.accessToken, roomId);

    // no endpoint cancels yet, so we use the database
    await db.orm.public.Booking.where({ id: first.body.data.id }).update({ status: 'cancelled' });
    const second = await bookAndTrack(b.accessToken, roomId);

    expect(second.statusCode).toBe(201);
  });

  it('an expired pending booking frees the slot and becomes cancelled', async () => {
    const { roomId } = await ownerWithOpenRoom();
    const a = await loginUser('customer');
    const b = await loginUser('customer');
    const first = await bookAndTrack(a.accessToken, roomId);

    await db.orm.public.Booking.where({ id: first.body.data.id }).update({
      expiresAt: new Date(Date.now() - 60_000),
    });
    const second = await bookAndTrack(b.accessToken, roomId);

    expect(second.statusCode).toBe(201);
    const old = await db.orm.public.Booking.where({ id: first.body.data.id }).first();
    expect(old!.status).toBe('cancelled');
  });

  it('returns 409 when the owner blocked the time', async () => {
    const { accessToken, roomId } = await ownerWithOpenRoom();
    const customer = await loginUser('customer');
    await addUnavailability(accessToken, roomId, {
      dayDate: '2099-01-05',
      startAt: '10:00',
      endAt: '12:00',
    });

    const blocked = await bookAndTrack(customer.accessToken, roomId, { startAt: '10:00' });
    const touching = await bookAndTrack(customer.accessToken, roomId, { startAt: '12:00' });

    expect(blocked.statusCode).toBe(409);
    expect(blocked.body.error.code).toBe(ERROR_CODES.BOOKING_ROOM_BLOCKED);
    expect(touching.statusCode).toBe(201);
  });

  it('returns 409 when two bookings pass the check at the same time', async () => {
    const { roomId } = await ownerWithOpenRoom();
    const a = await loginUser('customer');
    const b = await loginUser('customer');
    await bookAndTrack(a.accessToken, roomId);

    // pretend the check found nothing, like in a real race
    vi.spyOn(bookingsRepository, 'findActiveBySlot').mockResolvedValueOnce(null);
    const res = await bookAndTrack(b.accessToken, roomId);

    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe(ERROR_CODES.BOOKING_SLOT_TAKEN);
  });
});
