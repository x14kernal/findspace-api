import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { bookingsController } from '../modules/bookings/bookings.controller';
import { validateRequest } from '../middleware/validate-request';
import { bookingIdParamSchema, listBookingQuerySchema } from '../schemas/booking.schema';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get(
  '/bookings',
  validateRequest(listBookingQuerySchema, 'query'),
  bookingsController.listForAdmin,
);
router.get(
  '/bookings/:bookingId',
  validateRequest(bookingIdParamSchema, 'params'),
  bookingsController.getOneForAdmin,
);

export default router;
