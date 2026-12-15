import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate-request';
import { bookingsController } from '../modules/bookings/bookings.controller';
import {
  bookingIdParamSchema,
  cancelBookingByOwnerSchema,
  createBookingSchema,
  listBookingQuerySchema,
} from '../schemas/booking.schema';

const router = Router();

// Cutomer bookings routes
router.get(
  '/me/bookings',
  authenticate,
  authorize('customer'),
  validateRequest(listBookingQuerySchema, 'query'),
  bookingsController.listMine,
);

router.get(
  '/me/bookings/:bookingId',
  authenticate,
  authorize('customer'),
  validateRequest(bookingIdParamSchema, 'params'),
  bookingsController.getOneMine,
);

router.post(
  '/me/bookings',
  authenticate,
  authorize('customer'),
  validateRequest(createBookingSchema),
  bookingsController.create,
);

router.patch(
  '/me/bookings/:bookingId/cancel',
  authenticate,
  authorize('customer'),
  validateRequest(bookingIdParamSchema, 'params'),
  bookingsController.cancelMine,
);

// Owner bookings routes
router.get(
  '/owner/bookings',
  authenticate,
  authorize('owner'),
  validateRequest(listBookingQuerySchema, 'query'),
  bookingsController.listForOwner,
);

router.get(
  '/owner/bookings/:bookingId',
  authenticate,
  authorize('owner'),
  validateRequest(bookingIdParamSchema, 'params'),
  bookingsController.getOneForOwner,
);

router.patch(
  '/owner/bookings/:bookingId/confirm',
  authenticate,
  authorize('owner'),
  validateRequest(bookingIdParamSchema, 'params'),
  bookingsController.confirmForOwner,
);

router.patch(
  '/owner/bookings/:bookingId/cancel',
  authenticate,
  authorize('owner'),
  validateRequest(bookingIdParamSchema, 'params'),
  validateRequest(cancelBookingByOwnerSchema),
  bookingsController.cancelForOwner,
);

export default router;
