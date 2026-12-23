import { BadRequestError } from '../../errors/bad-request.error';
import { ConflictError } from '../../errors/conflict.error';
import { NotFoundError } from '../../errors/not-found.error';
import { ERROR_CODES } from '../../i18n';
import { db } from '../../prisma/db';
import type {
  Booking,
  BookingWithRoom,
  CreateBookingInput,
  BookingsPage,
  CancelBookingByOwner,
} from '../../types/booking.types';
import { dayOfWeekOf, nowInTimezone, toMinutes } from '../../utils/date';
import { notificationsService } from '../notifications/notifications.service';
import { publicRoomsService } from '../public-rooms/public-rooms.service';
import { hasOverlap } from '../room-unavailabilities/room-unavailabilities.rules';
import { bookingsRepository } from './bookings.repository';
import { getEffectiveStatus } from './bookings.rules';

const PENDING_BOOKING_MINUTES = 20;
// 23505 is the Postgres code for a unique violation
function isUniqueViolation(error: unknown): boolean {
  return (error as { sqlState?: string } | null)?.sqlState === '23505';
}

export const bookingsService = {
  async getMine(customerId: string, page: number, limit: number): Promise<BookingsPage> {
    const [bookings, total] = await Promise.all([
      bookingsRepository.findBookingsForCustomer(customerId, page, limit),
      bookingsRepository.countBookingsForCustomer(customerId),
    ]);

    return { bookings, page, total, limit };
  },

  async getOneMine(customerId: string, bookingId: string): Promise<BookingWithRoom> {
    const booking = await bookingsRepository.findByIdForCustomer(customerId, bookingId);

    if (!booking) {
      throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
    }

    return booking;
  },

  async cancelMine(customerId: string, bookingId: string): Promise<BookingWithRoom> {
    const booking = await bookingsRepository.findByIdForCustomer(customerId, bookingId);

    if (!booking) {
      throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
    }

    if (getEffectiveStatus(booking, new Date()) === 'cancelled') {
      throw new ConflictError(
        'The booking is already cancelled or exipred.',
        ERROR_CODES.BOOKING_ALREADY_CANCELLED_OR_EXPIRED,
      );
    }

    const workspace = await bookingsRepository.findWorkspaceByBookingId(booking.id);

    if (!workspace) {
      throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
    }

    const { todayDate, nowTime } = nowInTimezone(workspace.timezone);

    if (
      booking.date < todayDate ||
      (booking.date === todayDate && booking.startAt.slice(0, 5) <= nowTime)
    ) {
      throw new BadRequestError(
        'The booking is already started.',
        ERROR_CODES.BOOKING_ALREADY_STARTED,
      );
    }

    return db.transaction(async (tx) => {
      const updated = await bookingsRepository.cancel(customerId, booking.id, new Date(), tx);

      if (!updated) {
        throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
      }

      await notificationsService.notify(
        workspace.ownerId,
        'BOOKING_CANCELLED_BY_CUSTOMER',
        booking.id,
        tx,
      );

      return updated;
    });
  },

  async create(customerId: string, data: CreateBookingInput): Promise<Booking> {
    const room = await publicRoomsService.getOne(data.roomId);
    const { todayDate, nowTime } = nowInTimezone(room.workspace.timezone);

    if (data.date < todayDate || (data.date === todayDate && data.startAt <= nowTime)) {
      throw new BadRequestError('Date/Time is in past.', ERROR_CODES.BOOKING_TIME_IN_PAST);
    }

    const openingHours = room.openingHours.find((i) => i.dayOfWeek === dayOfWeekOf(data.date));

    if (!openingHours) {
      throw new BadRequestError('The room is unavailable.', ERROR_CODES.BOOKING_ROOM_UNAVAILABLE);
    }

    const endAt = `${String(Number(data.startAt.slice(0, 2)) + 1).padStart(2, '0')}:00`;

    if (data.startAt < openingHours.startAt.slice(0, 5) || endAt > openingHours.endAt.slice(0, 5)) {
      throw new BadRequestError(
        'The booking is outside the opening hours.',
        ERROR_CODES.BOOKING_OUTSIDE_OPENING_HOURS,
      );
    }

    if (await hasOverlap(room.id, { dayDate: data.date, startAt: data.startAt, endAt })) {
      throw new ConflictError(
        'This room is blocked for this period.',
        ERROR_CODES.BOOKING_ROOM_BLOCKED,
      );
    }

    const pendingMinutes =
      data.date === todayDate
        ? Math.min(PENDING_BOOKING_MINUTES, toMinutes(data.startAt) - toMinutes(nowTime))
        : PENDING_BOOKING_MINUTES;

    try {
      return await db.transaction(async (tx) => {
        await bookingsRepository.cancelExpiredPendingBySlot(
          room.id,
          data.date,
          data.startAt,
          new Date(),
          tx,
        );

        const slotTaken = await bookingsRepository.findActiveBySlot(
          room.id,
          data.date,
          data.startAt,
          tx,
        );

        if (slotTaken) {
          throw new ConflictError(
            'This booking slot is already taken.',
            ERROR_CODES.BOOKING_SLOT_TAKEN,
          );
        }

        const created = await bookingsRepository.create(
          {
            ...data,
            roomId: room.id,
            userId: customerId,
            expiresAt: new Date(Date.now() + pendingMinutes * 60_000),
          },
          tx,
        );

        await notificationsService.notify(
          room.workspace.ownerId,
          'BOOKING_CREATED',
          created.id,
          tx,
        );

        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError(
          'This booking slot is already taken.',
          ERROR_CODES.BOOKING_SLOT_TAKEN,
        );
      }
      throw error;
    }
  },

  async getAllForOwner(ownerId: string, page: number, limit: number): Promise<BookingsPage> {
    const [bookings, total] = await Promise.all([
      bookingsRepository.findBookingsForOwner(ownerId, page, limit),
      bookingsRepository.countBookingsForOwner(ownerId),
    ]);

    return { bookings, page, total, limit };
  },

  async getOneForOwner(ownerId: string, bookingId: string): Promise<BookingWithRoom> {
    const booking = await bookingsRepository.findByIdForOwner(ownerId, bookingId);

    if (!booking) {
      throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
    }

    return booking;
  },

  async confirmForOwner(ownerId: string, bookingId: string): Promise<BookingWithRoom> {
    const booking = await bookingsRepository.findByIdForOwner(ownerId, bookingId);

    if (!booking) {
      throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
    }

    const bookingStatus = getEffectiveStatus(booking, new Date());

    if (bookingStatus === 'cancelled' || bookingStatus === 'confirmed') {
      throw new ConflictError(
        'The booking is already cancelled or confirmed.',
        ERROR_CODES.BOOKING_ALREADY_CONFIRMED_OR_EXPIRED,
      );
    }

    return db.transaction(async (tx) => {
      const updated = await bookingsRepository.confirmForOwner(ownerId, booking.id, new Date(), tx);

      if (!updated) {
        throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
      }

      await notificationsService.notify(booking.userId, 'BOOKING_CONFIRMED', booking.id, tx);

      return updated;
    });
  },

  async cancelForOwner(
    ownerId: string,
    bookingId: string,
    { reason }: CancelBookingByOwner,
  ): Promise<BookingWithRoom> {
    const booking = await bookingsRepository.findByIdForOwner(ownerId, bookingId);

    if (!booking) {
      throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
    }

    if (getEffectiveStatus(booking, new Date()) === 'cancelled') {
      throw new ConflictError(
        'The booking is already cancelled or exipred.',
        ERROR_CODES.BOOKING_ALREADY_CANCELLED_OR_EXPIRED,
      );
    }

    const workspace = await bookingsRepository.findWorkspaceByBookingId(booking.id);
    if (!workspace) {
      throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
    }

    const { todayDate, nowTime } = nowInTimezone(workspace.timezone);

    if (
      booking.date < todayDate ||
      (booking.date === todayDate && booking.startAt.slice(0, 5) <= nowTime)
    ) {
      throw new BadRequestError(
        'The booking is already started.',
        ERROR_CODES.BOOKING_ALREADY_STARTED,
      );
    }

    return db.transaction(async (tx) => {
      const updated = await bookingsRepository.cancelForOwner(
        ownerId,
        booking.id,
        new Date(),
        reason,
        tx,
      );

      if (!updated) {
        throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
      }

      await notificationsService.notify(
        booking.userId,
        'BOOKING_CANCELLED_BY_OWNER',
        booking.id,
        tx,
      );

      return updated;
    });
  },

  hasAnyForRoom(roomId: string) {
    return bookingsRepository.existsForRoom(roomId);
  },

  hasAnyForOwner(ownerId: string) {
    return bookingsRepository.existsForOwner(ownerId);
  },

  async getAllForAdmin(page: number, limit: number): Promise<BookingsPage> {
    const [bookings, total] = await Promise.all([
      bookingsRepository.findBookingsForAdmin(page, limit),
      bookingsRepository.countBookingsForAdmin(),
    ]);

    return { bookings, page, total, limit };
  },

  async getOneForAdmin(bookingId: string): Promise<BookingWithRoom> {
    const booking = await bookingsRepository.findById(bookingId);

    if (!booking) {
      throw new NotFoundError('The booking is not found.', ERROR_CODES.BOOKING_NOT_FOUND);
    }

    return booking;
  },

  hasAnyForUser(userId: string) {
    return bookingsRepository.existsForUser(userId);
  },
};
