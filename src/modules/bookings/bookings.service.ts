import type { Booking, CreateBookingInput } from '../../types/booking.types';
import { publicRoomsService } from '../public-rooms/public-rooms.service';
import { bookingsRepository } from './bookings.repository';

const PENDING_BOOKING_MINUTES = 20;

export const bookingsService = {
  async create(customerId: string, data: CreateBookingInput): Promise<Booking> {
    const room = await publicRoomsService.getOne(data.roomId);
    const booking = await bookingsRepository.create({
      ...data,
      roomId: room.id,
      userId: customerId,
      expiresAt: new Date(Date.now() + PENDING_BOOKING_MINUTES * 60_000),
    });
    return booking;
  },
};
