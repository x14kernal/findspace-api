import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { PATHS } from '../constants';
import {
  addRoom,
  addWorkspace,
  authed,
  cleanup,
  loginUser,
  trackBooking,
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

// owner + open workspace + room, and one customer booking
const setupBooking = async () => {
  const owner = await loginUser('owner');
  await addWorkspace(owner.accessToken);
  const put = await authed('put', PATHS.workspaceAvailability, owner.accessToken).send(
    validAvailabilityBody(),
  );
  expect(put.statusCode).toBe(200);
  const room = await addRoom(owner.accessToken);

  const customer = await loginUser();
  const res = await authed('post', PATHS.bookings, customer.accessToken).send(
    validBookingBody(room.id),
  );
  if (res.body.data?.id) trackBooking(res.body.data.id);
  expect(res.statusCode).toBe(201);

  return { owner, customer, room, bookingId: res.body.data.id as string };
};

const getNotes = async (token: string) => {
  const res = await authed('get', PATHS.notifications, token);
  expect(res.statusCode).toBe(200);
  return res.body.data;
};

describe('booking events create notifications', () => {
  it('a new booking tells the owner only', async () => {
    const { owner, customer, bookingId } = await setupBooking();

    const notes = await getNotes(owner.accessToken);

    expect(notes).toHaveLength(1);
    expect(notes[0].type).toBe('BOOKING_CREATED');
    expect(notes[0].data).toEqual({ bookingId });
    expect(notes[0].readAt).toBeNull();
    expect(notes[0]).not.toHaveProperty('recipientId');
    expect(await getNotes(customer.accessToken)).toHaveLength(0);
  }, 60000);

  it('confirm tells the customer', async () => {
    const { owner, customer, bookingId } = await setupBooking();

    const res = await authed('patch', PATHS.confirmOwnerBooking(bookingId), owner.accessToken);
    expect(res.statusCode).toBe(200);

    const notes = await getNotes(customer.accessToken);
    expect(notes).toHaveLength(1);
    expect(notes[0].type).toBe('BOOKING_CONFIRMED');
  }, 60000);

  it('owner cancel tells the customer', async () => {
    const { owner, customer, bookingId } = await setupBooking();

    const res = await authed('patch', PATHS.cancelOwnerBooking(bookingId), owner.accessToken).send({
      reason: 'Closed for repairs',
    });
    expect(res.statusCode).toBe(200);

    const notes = await getNotes(customer.accessToken);
    expect(notes).toHaveLength(1);
    expect(notes[0].type).toBe('BOOKING_CANCELLED_BY_OWNER');
  }, 60000);

  it('customer cancel tells the owner, newest first', async () => {
    const { owner, customer, bookingId } = await setupBooking();

    const res = await authed('patch', PATHS.cancelBooking(bookingId), customer.accessToken);
    expect(res.statusCode).toBe(200);

    const notes = await getNotes(owner.accessToken);
    expect(notes.map((n: { type: string }) => n.type)).toEqual([
      'BOOKING_CANCELLED_BY_CUSTOMER',
      'BOOKING_CREATED',
    ]);
    expect(await getNotes(customer.accessToken)).toHaveLength(0);
  }, 60000);

  it('a failed booking creates no notification', async () => {
    const { owner, room } = await setupBooking();
    const other = await loginUser();

    const res = await authed('post', PATHS.bookings, other.accessToken).send(
      validBookingBody(room.id),
    );
    expect(res.statusCode).toBe(409);

    expect(await getNotes(owner.accessToken)).toHaveLength(1);
  }, 60000);
});

describe('GET /me/notifications', () => {
  it('pages the list and sends the total', async () => {
    const { owner, customer, bookingId } = await setupBooking();
    await authed('patch', PATHS.cancelBooking(bookingId), customer.accessToken);

    const res = await authed('get', PATHS.notifications, owner.accessToken).query({
      page: 2,
      limit: 1,
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].type).toBe('BOOKING_CREATED');
    expect(res.body.meta).toEqual({ page: 2, limit: 1, total: 2 });
  }, 60000);

  it('returns 401 without a token', async () => {
    const res = await request(app).get(PATHS.notifications);

    expect(res.statusCode).toBe(401);
  });
});

describe('PATCH /me/notifications/:notificationId/read', () => {
  it('marks as read, and keeps the first time', async () => {
    const { owner } = await setupBooking();
    const [note] = await getNotes(owner.accessToken);

    const first = await authed('patch', PATHS.readNotification(note.id), owner.accessToken);
    expect(first.statusCode).toBe(200);
    expect(first.body.data.readAt).not.toBeNull();

    const second = await authed('patch', PATHS.readNotification(note.id), owner.accessToken);
    expect(second.statusCode).toBe(200);
    expect(second.body.data.readAt).toBe(first.body.data.readAt);
  }, 60000);

  it("returns 404 for another user's notification", async () => {
    const { owner, customer } = await setupBooking();
    const [note] = await getNotes(owner.accessToken);

    const res = await authed('patch', PATHS.readNotification(note.id), customer.accessToken);
    expect(res.statusCode).toBe(404);

    const [after] = await getNotes(owner.accessToken);
    expect(after.readAt).toBeNull();
  }, 60000);

  it.each([
    { id: randomUUID(), status: 404 },
    { id: 'abc', status: 400 },
  ])('returns $status for id $id', async ({ id, status }) => {
    const { accessToken } = await loginUser();

    const res = await authed('patch', PATHS.readNotification(id), accessToken);

    expect(res.statusCode).toBe(status);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).patch(PATHS.readNotification(randomUUID()));

    expect(res.statusCode).toBe(401);
  });
});
