import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { usersController } from '../modules/users/users.controller';
import { validateRequest } from '../middleware/validate-request';
import { createProfileSchema, updateProfileSchema } from '../schemas/user.schema';
import { uploadImage } from '../middleware/upload';
import { authorize } from '../middleware/authorize';
import { bookingsController } from '../modules/bookings/bookings.controller';
import { listBookingQuerySchema } from '../schemas/booking.schema';

const router = Router();

router.get('/', authenticate, usersController.getMe);

router.post(
  '/profile',
  authenticate,
  validateRequest(createProfileSchema),
  usersController.createProfile,
);

router.patch(
  '/profile',
  authenticate,
  validateRequest(updateProfileSchema),
  usersController.updateProfile,
);

router.put('/avatar', authenticate, uploadImage, usersController.updateAvatar);
router.get(
  '/bookings',
  authenticate,
  authorize('customer'),
  validateRequest(listBookingQuerySchema, 'query'),
  bookingsController.listMine,
);

export default router;
