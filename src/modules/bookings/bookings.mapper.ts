import type {
  Booking,
  BookingResponse,
  BookingWithRoom,
  BookingWithRoomResponse,
  BookingsPage,
  BookingsPageResponse,
} from '../../types/booking.types';
import { getEffectiveStatus } from './bookings.rules';

export function toBookingResponse(booking: Booking): BookingResponse {
  return {
    id: booking.id,
    roomId: booking.roomId,
    date: booking.date,
    startAt: booking.startAt.slice(0, 5),
    customerPhoneNumber: booking.customerPhoneNumber,
    status: getEffectiveStatus(booking, new Date()),
    createdAt: booking.createdAt.toISOString(),
    expiresAt: booking.expiresAt.toISOString(),
    cancellationReason: booking.cancellationReason,
  };
}

export function toBookingWithRoomResponse(booking: BookingWithRoom): BookingWithRoomResponse {
  return {
    roomCode: booking.room.code,
    roomName: booking.room.name,
    ...toBookingResponse(booking),
  };
}

export function toBookingsPageResponse(data: BookingsPage): BookingsPageResponse {
  return {
    bookings: data.bookings.map((b) => toBookingWithRoomResponse(b)),
    limit: data.limit,
    page: data.page,
    total: data.total,
  };
}
