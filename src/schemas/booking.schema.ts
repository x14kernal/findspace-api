import z from 'zod';
import { listQuerySchema } from './common';

export const bookingIdParamSchema = z.object({ bookingId: z.uuid() });

export const createBookingSchema = z.object({
  roomId: z.uuid(),
  date: z.iso.date(),
  startAt: z.string().regex(/^([01]\d|2[0-3]):00$/),
  customerPhoneNumber: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/),
});

export const listBookingQuerySchema = listQuerySchema;

export const cancelBookingByOwnerSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});
