import z from 'zod';
import { timeSchema } from './common';

export const createBookingSchema = z.object({
  roomId: z.uuid(),
  date: z.iso.date(),
  startAt: z.string().regex(/^([01]\d|2[0-3]):00$/),
  customerPhoneNumber: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/),
});
