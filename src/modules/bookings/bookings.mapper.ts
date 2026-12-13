import type {
  Booking,
  BookingResponse,
  BookingWithRoom,
  MineBookingListItem,
  MineBookings,
  MineBookingsResponse,
} from '../../types/booking.types';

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

export function toMineBookingResponse(booking: BookingWithRoom): MineBookingListItem {
  return {
    roomCode: booking.room.code,
    roomName: booking.room.name,
    ...toBookingResponse(booking),
  };
}

export function toMineBookingsResponse(data: MineBookings): MineBookingsResponse {
  return {
    bookings: data.bookings.map((b) => toMineBookingResponse(b)),
    limit: data.limit,
    page: data.page,
    total: data.total,
  };
}
