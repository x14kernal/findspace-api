import type { Booking, BookingResponse } from '../../types/booking.types';

export function toBookingResponse(booking: Booking): BookingResponse {
  return {
    id: booking.id,
    roomId: booking.roomId,
    date: booking.date,
    startAt: booking.startAt.slice(0, 5),
    customerPhoneNumber: booking.customerPhoneNumber,
    status: booking.status,
    createdAt: booking.createdAt.toISOString(),
    expiresAt: booking.expiresAt.toISOString(),
  };
}

export function toBookingsResponse(items: Booking[]): { bookings: BookingResponse[] } {
  return {
    bookings: items.map((i) => toBookingResponse(i)),
  };
}
