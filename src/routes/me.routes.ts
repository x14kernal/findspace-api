import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { usersController } from '../modules/users/users.controller';
import { validateRequest } from '../middleware/validate-request';
import { createProfileSchema, updateProfileSchema } from '../schemas/user.schema';
import { uploadImage } from '../middleware/upload';
import { listQuerySchema } from '../schemas/common';
import { notificationsController } from '../modules/notifications/notifications.controller';
import { notificationIdParamSchema } from '../schemas/notification.schema';

const router = Router();

router.get('/', authenticate, usersController.getMe);
router.delete('/', authenticate, usersController.deleteMe);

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
  '/notifications',
  authenticate,
  validateRequest(listQuerySchema, 'query'),
  notificationsController.getMine,
);

router.patch(
  '/notifications/:notificationId/read',
  authenticate,
  validateRequest(notificationIdParamSchema, 'params'),
  notificationsController.markRead,
);

export default router;
