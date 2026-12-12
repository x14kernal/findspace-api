import { db } from '../../prisma/db';
import type { CreateBookingRow } from '../../types/booking.types';
import type { DbClient } from '../../types/common';

export const bookingsRepository = {
  create(data: CreateBookingRow, client: DbClient = db) {
    return client.orm.public.Booking.create(data);
  },
};
