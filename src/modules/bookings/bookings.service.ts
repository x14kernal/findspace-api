import { BadRequestError } from '../../errors/bad-request.error';
import { ERROR_CODES } from '../../i18n';
import type { Booking, CreateBookingInput } from '../../types/booking.types';
import { dayOfWeekOf, nowInTimezone } from '../../utils/date';
import { publicRoomsService } from '../public-rooms/public-rooms.service';
import { bookingsRepository } from './bookings.repository';

const PENDING_BOOKING_MINUTES = 20;

export const bookingsService = {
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

    const booking = await bookingsRepository.create({
      ...data,
      roomId: room.id,
      userId: customerId,
      expiresAt: new Date(Date.now() + PENDING_BOOKING_MINUTES * 60_000),
    });
    return booking;
  },
};
