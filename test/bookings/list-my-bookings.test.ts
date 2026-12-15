import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
import { db } from '../../src/prisma/db';

beforeAll(() => redis.connect());
afterAll(async () => {
  await cleanup();
  await redis.quit();
}, 60000);

async function ownerWithOpenRoom() {
  const owner = await loginUser('owner');
  await addWorkspace(owner.accessToken);
  await authed('put', PATHS.workspaceAvailability, owner.accessToken).send(validAvailabilityBody());
  const room = await addRoom(owner.accessToken);
  return { owner, room };
}

async function book(token: string, roomId: string, startAt: string) {
  const res = await authed('post', PATHS.bookings, token).send({
    ...validBookingBody(roomId),
    startAt,
  });
  if (res.body.data) trackBooking(res.body.data.id);
  expect(res.status).toBe(201);
  return res.body.data;
}

describe('GET /me/bookings', () => {
  it('shows only the bookings of this customer', async () => {
    const { room } = await ownerWithOpenRoom();
    const customerA = await loginUser();
    const customerB = await loginUser();

    const bookingA = await book(customerA.accessToken, room.id, '10:00');
    await book(customerB.accessToken, room.id, '11:00');

    const res = await authed('get', PATHS.myBookings, customerA.accessToken);

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      id: bookingA.id,
      startAt: '10:00',
      roomName: room.name,
      roomCode: room.code,
    });
  });

  it('returns 403 for an owner', async () => {
    const owner = await loginUser('owner');

    const res = await authed('get', PATHS.myBookings, owner.accessToken);

    expect(res.status).toBe(403);
  });

  it('shows an expired pending booking as cancelled', async () => {
    const { room } = await ownerWithOpenRoom();
    const customer = await loginUser();
    const booking = await book(customer.accessToken, room.id, '10:00');

    // make it expired: 1 minute ago
    await db.orm.public.Booking.where({ id: booking.id }).update({
      expiresAt: new Date(Date.now() - 60_000),
    });

    const res = await authed('get', PATHS.myBookings, customer.accessToken);

    expect(res.status).toBe(200);
    expect(res.body.data[0].status).toBe('cancelled');

    // the GET did not change the row
    const row = await db.orm.public.Booking.where({ id: booking.id }).first();
    expect(row?.status).toBe('pending');
  });
});

describe('GET /me/bookings/:bookingId', () => {
  it('returns the customer their own booking', async () => {
    const { room } = await ownerWithOpenRoom();
    const customer = await loginUser();
    const booking = await book(customer.accessToken, room.id, '10:00');

    const res = await authed('get', PATHS.booking(booking.id), customer.accessToken);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: booking.id,
      roomName: room.name,
      roomCode: room.code,
    });
  });

  it("returns 404 for another customer's booking", async () => {
    const { room } = await ownerWithOpenRoom();
    const customerA = await loginUser();
    const customerB = await loginUser();
    const bookingA = await book(customerA.accessToken, room.id, '10:00');

    const res = await authed('get', PATHS.booking(bookingA.id), customerB.accessToken);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /me/bookings/:bookingId/cancel', () => {
  // make one customer with one booking
  async function customerWithBooking() {
    const { room } = await ownerWithOpenRoom();
    const customer = await loginUser();
    const booking = await book(customer.accessToken, room.id, '10:00');
    return { room, customer, booking };
  }

  it('cancels the booking and frees the slot', async () => {
    const { room, customer, booking } = await customerWithBooking();

    const res = await authed('patch', PATHS.cancelBooking(booking.id), customer.accessToken);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');

    // the same time can be booked again
    const d = await book(customer.accessToken, room.id, '10:00');
  });

  it("returns 404 for another customer's booking", async () => {
    const { booking } = await customerWithBooking();
    const other = await loginUser();

    const res = await authed('patch', PATHS.cancelBooking(booking.id), other.accessToken);

    expect(res.status).toBe(404);
  });

  it('returns 409 when cancelled two times', async () => {
    const { customer, booking } = await customerWithBooking();
    await authed('patch', PATHS.cancelBooking(booking.id), customer.accessToken);

    const res = await authed('patch', PATHS.cancelBooking(booking.id), customer.accessToken);

    expect(res.status).toBe(409);
  });

  it('returns 400 when the booking already started', async () => {
    const { customer, booking } = await customerWithBooking();
    // move the booking to the past
    await db.orm.public.Booking.where({ id: booking.id }).update({ date: '2000-01-01' });

    const res = await authed('patch', PATHS.cancelBooking(booking.id), customer.accessToken);

    expect(res.status).toBe(400);
  });
});

describe('GET /owner/bookings', () => {
  it('shows the owner all bookings of their rooms only', async () => {
    // owner A: 2 rooms
    const { owner, room: room1 } = await ownerWithOpenRoom();
    const room2 = await addRoom(owner.accessToken, { code: 'Z-2' });
    // owner B: 1 room
    const { room: otherRoom } = await ownerWithOpenRoom();
    const customer = await loginUser();

    // 2 bookings in each room of owner A
    const b1 = await book(customer.accessToken, room1.id, '10:00');
    const b2 = await book(customer.accessToken, room1.id, '11:00');
    const b3 = await book(customer.accessToken, room2.id, '10:00');
    const b4 = await book(customer.accessToken, room2.id, '11:00');
    // 1 booking for owner B
    await book(customer.accessToken, otherRoom.id, '10:00');

    const res = await authed('get', PATHS.ownerBookings, owner.accessToken);

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(4);
    // newest first
    expect(res.body.data.map((b: { id: string }) => b.id)).toEqual([b4.id, b3.id, b2.id, b1.id]);
    expect(res.body.data[0]).toMatchObject({
      roomName: room2.name,
      customerPhoneNumber: '+201001234567',
    });

    // page 2 with 3 per page has 1 booking
    const page2 = await authed('get', `${PATHS.ownerBookings}?limit=3&page=2`, owner.accessToken);
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.meta.total).toBe(4);
  }, 60000);

  it('returns 403 for a customer', async () => {
    const customer = await loginUser();

    const res = await authed('get', PATHS.ownerBookings, customer.accessToken);

    expect(res.status).toBe(403);
  });
});

describe('GET /owner/bookings/:bookingId', () => {
  it('shows the owner one booking of their room', async () => {
    const { owner, room } = await ownerWithOpenRoom();
    const customer = await loginUser();
    const booking = await book(customer.accessToken, room.id, '10:00');

    const res = await authed('get', PATHS.ownerBooking(booking.id), owner.accessToken);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: booking.id,
      roomName: room.name,
      customerPhoneNumber: '+201001234567',
    });
  });

  it("returns 404 for another owner's booking", async () => {
    const { room } = await ownerWithOpenRoom();
    const { owner: otherOwner } = await ownerWithOpenRoom();
    const customer = await loginUser();
    const booking = await book(customer.accessToken, room.id, '10:00');

    const res = await authed('get', PATHS.ownerBooking(booking.id), otherOwner.accessToken);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /owner/bookings/:bookingId/confirm', () => {
  async function ownerWithBooking() {
    const { owner, room } = await ownerWithOpenRoom();
    const customer = await loginUser();
    const booking = await book(customer.accessToken, room.id, '10:00');
    return { owner, booking };
  }

  it('confirms a pending booking', async () => {
    const { owner, booking } = await ownerWithBooking();

    const res = await authed('patch', PATHS.confirmOwnerBooking(booking.id), owner.accessToken);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('confirmed');
  });

  it("returns 404 for another owner's booking", async () => {
    const { booking } = await ownerWithBooking();
    const { owner: otherOwner } = await ownerWithOpenRoom();

    const res = await authed(
      'patch',
      PATHS.confirmOwnerBooking(booking.id),
      otherOwner.accessToken,
    );

    expect(res.status).toBe(404);
  });

  it('returns 409 when confirmed two times', async () => {
    const { owner, booking } = await ownerWithBooking();
    await authed('patch', PATHS.confirmOwnerBooking(booking.id), owner.accessToken);

    const res = await authed('patch', PATHS.confirmOwnerBooking(booking.id), owner.accessToken);

    expect(res.status).toBe(409);
  });

  it('returns 409 for an expired booking', async () => {
    const { owner, booking } = await ownerWithBooking();
    // make it expired: 1 minute ago
    await db.orm.public.Booking.where({ id: booking.id }).update({
      expiresAt: new Date(Date.now() - 60_000),
    });

    const res = await authed('patch', PATHS.confirmOwnerBooking(booking.id), owner.accessToken);

    expect(res.status).toBe(409);
  });
});

describe('PATCH /owner/bookings/:bookingId/cancel', () => {
  const body = { reason: 'Room is broken' };

  async function ownerWithBooking() {
    const { owner, room } = await ownerWithOpenRoom();
    const customer = await loginUser();
    const booking = await book(customer.accessToken, room.id, '10:00');
    return { owner, room, customer, booking };
  }

  it('cancels the booking and saves the reason', async () => {
    const { owner, booking } = await ownerWithBooking();

    const res = await authed('patch', PATHS.cancelOwnerBooking(booking.id), owner.accessToken).send(
      body,
    );

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');

    const row = await db.orm.public.Booking.where({ id: booking.id }).first();
    expect(row?.cancellationReason).toBe(body.reason);
  });

  it("returns 404 for another owner's booking", async () => {
    const { booking } = await ownerWithBooking();
    const { owner: otherOwner } = await ownerWithOpenRoom();

    const res = await authed(
      'patch',
      PATHS.cancelOwnerBooking(booking.id),
      otherOwner.accessToken,
    ).send(body);

    expect(res.status).toBe(404);
  });

  it('returns 400 without a reason', async () => {
    const { owner, booking } = await ownerWithBooking();

    const res = await authed('patch', PATHS.cancelOwnerBooking(booking.id), owner.accessToken).send(
      {},
    );

    expect(res.status).toBe(400);
  });

  it('returns 409 when cancelled two times', async () => {
    const { owner, booking } = await ownerWithBooking();
    await authed('patch', PATHS.cancelOwnerBooking(booking.id), owner.accessToken).send(body);

    const res = await authed('patch', PATHS.cancelOwnerBooking(booking.id), owner.accessToken).send(
      body,
    );

    expect(res.status).toBe(409);
  });
});
