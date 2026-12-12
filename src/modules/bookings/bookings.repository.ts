import { db } from '../../prisma/db';
import type { CreateBookingRow } from '../../types/booking.types';
import type { DbClient } from '../../types/common';

export const bookingsRepository = {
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
};
