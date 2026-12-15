import type z from 'zod';
import type {
  cancelBookingByOwnerSchema,
  createBookingSchema,
  listBookingQuerySchema,
} from '../schemas/booking.schema';
import type { Exact } from './common';
import type { Room } from './room.types';

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled';

export type CreateBookingInput = Exact<z.infer<typeof createBookingSchema>>;

// what the repository saves: the input plus what the server sets
export type CreateBookingRow = CreateBookingInput & {
  userId: string;
  expiresAt: Date;
};

// full database row (what the service returns)
export type Booking = {
  id: string;
  roomId: string;
  userId: string;
  date: string; // YYYY-MM-DD
  startAt: string; // the database gives HH:mm:ss
  customerPhoneNumber: string;
  status: BookingStatus;
  expiresAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  cancelledById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

// what the client gets
export type BookingResponse = {
  id: string;
  roomId: string;
  date: string;
  startAt: string; // HH:mm
  customerPhoneNumber: string;
  status: BookingStatus;
  expiresAt: string; // ISO text
  createdAt: string; // ISO text
  cancellationReason: string | null;
};

export type ListBookingQuery = z.infer<typeof listBookingQuerySchema>;

export type BookingWithRoomResponse = BookingResponse & {
  roomName: string | null;
  roomCode: string;
};

// full database row (what the service returns)
export type BookingWithRoom = Booking & { room: Room };

export type BookingsPage = {
  bookings: BookingWithRoom[];
  page: number;
  limit: number;
  total: number;
};

export type BookingsPageResponse = {
  bookings: BookingWithRoomResponse[];
  page: number;
  limit: number;
  total: number;
};

export type CancelBookingByOwner = z.infer<typeof cancelBookingByOwnerSchema>;
