import type { Booking, BookingStatus } from '../../types/booking.types';

export function getEffectiveStatus(booking: Booking, now: Date): BookingStatus {
  if (booking.status === 'pending' && booking.expiresAt <= now) {
    return 'cancelled';
  }
  return booking.status;
}
