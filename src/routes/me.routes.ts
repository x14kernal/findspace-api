import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { usersController } from '../modules/users/users.controller';
import { validateRequest } from '../middleware/validate-request';
import { createProfileSchema, updateProfileSchema } from '../schemas/user.schema';
import { uploadImage } from '../middleware/upload';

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

export default router;
