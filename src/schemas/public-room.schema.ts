import z from 'zod';
import { timeSchema } from './common';

export const listPublicRoomsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(20).default(20),
    search: z.string().trim().min(1).max(100).optional(),
    country: z
      .string()
      .trim()
      .length(2)
      .regex(/^[a-zA-Z]{2}$/)
      .toUpperCase()
      .optional(),
    capacity: z.coerce.number().int().min(1).max(200).optional(),
    features: z
      .string()
      .transform((val) => [
        ...new Set(
          val
            .split(',')
            .map((item) => item.trim())
            .filter((item) => item.length > 0),
        ),
      ])
      .pipe(z.array(z.string().max(50)).min(1).max(10))
      .optional(),
    sort: z.enum(['newest', 'price_desc', 'price_asc']).default('newest'),
    date: z.iso
      .date()
      .refine((value) => {
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        return value >= yesterday;
      })
      .optional(),
    start_at: timeSchema.refine((value) => value.endsWith(':00')).optional(),
  })
  .refine((data) => (data.date === undefined) === (data.start_at === undefined), {
    path: ['start_at'],
  });
