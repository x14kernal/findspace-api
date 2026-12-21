import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { bookingsController } from '../modules/bookings/bookings.controller';
import { validateRequest } from '../middleware/validate-request';
import { bookingIdParamSchema, listBookingQuerySchema } from '../schemas/booking.schema';
import { roomsController } from '../modules/rooms/rooms.controller';
import { roomDetailsController } from '../modules/room-details/room-details.controller';
import { roomIdParamSchema } from '../schemas/room.schema';
import { listQuerySchema } from '../schemas/common';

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

router.get('/rooms', validateRequest(listQuerySchema, 'query'), roomsController.getAllForAdmin);

router.get(
  '/rooms/:roomId',
  authenticate,
  validateRequest(roomIdParamSchema, 'params'),
  roomDetailsController.getOneForAdmin,
);

router.delete(
  '/rooms/:roomId',
  authenticate,
  validateRequest(roomIdParamSchema, 'params'),
  roomsController.deleteOneForAdmin,
);

export default router;
