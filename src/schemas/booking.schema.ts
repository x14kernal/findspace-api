import z from 'zod';
import { timeSchema } from './common';

export const createBookingSchema = z.object({
  roomId: z.uuid(),
  date: z.iso.date(),
  startAt: timeSchema,
  customerPhoneNumber: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/),
});
