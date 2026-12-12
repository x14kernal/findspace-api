import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate-request';
import { bookingsController } from '../modules/bookings/bookings.controller';
import { createBookingSchema } from '../schemas/booking.schema';

const router = Router();

router.post(
  '/',
  authenticate,
  authorize('customer'),
  validateRequest(createBookingSchema),
  bookingsController.create,
);

export default router;
