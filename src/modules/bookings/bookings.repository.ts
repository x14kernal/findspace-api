import { db } from '../../prisma/db';
import type { BookingWithRoom, CreateBookingRow } from '../../types/booking.types';
import type { DbClient } from '../../types/common';

const ownedByOwner = (ownerId: string) =>
  db.orm.public.Booking.fragment((bookings) =>
    bookings.where((b) => b.room.some((r) => r.workspace.some({ ownerId }))),
  );

export const bookingsRepository = {
  findById(id: string, client: DbClient = db) {
    return client.orm.public.Booking.where({ id }).include('room').first();
  },

  async findWorkspaceByBookingId(id: string, client: DbClient = db) {
    const row = await client.orm.public.Booking.where({ id })
      .include('room', (r) => r.include('workspace'))
      .first();

    return row?.room?.workspace ?? null;
  },

  async findBookingsForCustomer(
    customerId: string,
    page: number,
    limit: number,
    client: DbClient = db,
  ): Promise<BookingWithRoom[]> {
    const items = await client.orm.public.Booking.where({ userId: customerId })
      .include('room')
      .orderBy([(b) => b.createdAt.desc(), (b) => b.id.desc()])
      .limit(limit)
      .offset((page - 1) * limit)
      .all()
      .toArray();

    return items;
  },

  findByIdForCustomer(customerId: string, bookingId: string, client: DbClient = db) {
    return client.orm.public.Booking.where({ userId: customerId, id: bookingId })
      .include('room')
      .first();
  },

  async countBookingsForCustomer(customerId: string, client: DbClient = db) {
    const result = await client.orm.public.Booking.where({ userId: customerId }).aggregate(
      (agg) => ({ total: agg.count() }),
    );
    return result.total;
  },

  create(data: CreateBookingRow, client: DbClient = db) {
    return client.orm.public.Booking.create(data);
  },

  findActiveBySlot(roomId: string, date: string, startAt: string, client: DbClient = db) {
    return client.orm.public.Booking.where({ roomId, date, startAt })
      .where((b) => b.status.neq('cancelled'))
      .first();
  },

  cancelExpiredPendingBySlot(
    roomId: string,
    date: string,
    startAt: string,
    now: Date,
    client: DbClient = db,
  ) {
    return client.orm.public.Booking.where({ roomId, date, startAt, status: 'pending' })
      .where((b) => b.expiresAt.lt(now))
      .updateAndCount({ status: 'cancelled', cancelledAt: now });
  },

  async cancel(customerId: string, bookingId: string, now: Date, client: DbClient = db) {
    const updated = await client.orm.public.Booking.where({
      id: bookingId,
      userId: customerId,
    }).update({
      status: 'cancelled',
      cancelledAt: now,
      cancelledById: customerId,
    });

    if (!updated) return null;
    return bookingsRepository.findByIdForCustomer(customerId, bookingId, client);
  },

  async findBookingsForOwner(
    ownerId: string,
    page: number,
    limit: number,
    client: DbClient = db,
  ): Promise<BookingWithRoom[]> {
    const items = await client.orm.public.Booking.with(ownedByOwner(ownerId))
      .include('room')
      .orderBy([(b) => b.createdAt.desc(), (b) => b.id.desc()])
      .limit(limit)
      .offset((page - 1) * limit)
      .all()
      .toArray();

    return items;
  },

  async countBookingsForOwner(ownerId: string, client: DbClient = db) {
    const result = await client.orm.public.Booking.with(ownedByOwner(ownerId)).aggregate((agg) => ({
      total: agg.count(),
    }));
    return result.total;
  },

  findByIdForOwner(ownerId: string, bookingId: string, client: DbClient = db) {
    return client.orm.public.Booking.with(ownedByOwner(ownerId))
      .where({ id: bookingId })
      .include('room')
      .first();
  },

  async confirmForOwner(ownerId: string, bookingId: string, now: Date, client: DbClient = db) {
    const updated = await client.orm.public.Booking.with(ownedByOwner(ownerId))
      .where({ id: bookingId })
      .update({
        status: 'confirmed',
        confirmedAt: now,
      });

    if (!updated) return null;
    return bookingsRepository.findByIdForOwner(ownerId, bookingId, client);
  },

  async cancelForOwner(
    ownerId: string,
    bookingId: string,
    now: Date,
    reason: string,
    client: DbClient = db,
  ) {
    const updated = await client.orm.public.Booking.with(ownedByOwner(ownerId))
      .where({ id: bookingId })
      .update({
        status: 'cancelled',
        cancelledAt: now,
        cancelledById: ownerId,
        cancellationReason: reason,
      });

    if (!updated) return null;
    return bookingsRepository.findByIdForOwner(ownerId, bookingId, client);
  },

  async existsForRoom(roomId: string, client: DbClient = db) {
    const booking = await client.orm.public.Booking.where({ roomId }).first();
    return booking !== null;
  },

  async existsForOwner(ownerId: string, client: DbClient = db) {
    const booking = await client.orm.public.Booking.with(ownedByOwner(ownerId)).first();
    return booking !== null;
  },

  async findBookingsForAdmin(
    page: number,
    limit: number,
    client: DbClient = db,
  ): Promise<BookingWithRoom[]> {
    const items = await client.orm.public.Booking.include('room')
      .orderBy([(b) => b.createdAt.desc(), (b) => b.id.desc()])
      .limit(limit)
      .offset((page - 1) * limit)
      .all()
      .toArray();

    return items;
  },

  async countBookingsForAdmin(client: DbClient = db) {
    const result = await client.orm.public.Booking.aggregate((agg) => ({ total: agg.count() }));
    return result.total;
  },

  async existsForUser(userId: string, client: DbClient = db) {
    const booking = await client.orm.public.Booking.where({ userId }).first();
    return booking !== null;
  },
};
