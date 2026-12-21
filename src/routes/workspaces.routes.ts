import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { workspacesController } from '../modules/workspaces/workspaces.controller';

import { createWorkspaceSchema, updateWorkspaceSchema } from '../schemas/workspace.schema';
import { validateRequest } from '../middleware/validate-request';
import { workspaceAvailabilitiesController } from '../modules/workspace-availabilities/workspace-availabilities.controller';
import { replaceWorkspaceAvailabilitiesSchema } from '../schemas/workspace-availability.schema';
import { uploadImage } from '../middleware/upload';
import { workspaceImagesController } from '../modules/workspace-images/workspace-images.controller';
import { createWorkspaceImageSchema, imageIdParamSchema } from '../schemas/workspace-image.schema';

const router = Router();

router.get('/', authenticate, authorize('owner'), workspacesController.getMine);
router.post(
  '/',
  authenticate,
  authorize('owner'),
  validateRequest(createWorkspaceSchema),
  workspacesController.create,
);
router.patch(
  '/',
  authenticate,
  authorize('owner'),
  validateRequest(updateWorkspaceSchema),
  workspacesController.update,
);
router.delete('/', authenticate, authorize('owner'), workspacesController.deleteOne);

router.get(
  '/availability',
  authenticate,
  authorize('owner'),
  workspaceAvailabilitiesController.get,
);
router.put(
  '/availability',
  authenticate,
  authorize('owner'),
  validateRequest(replaceWorkspaceAvailabilitiesSchema),
  workspaceAvailabilitiesController.replace,
);

router.post(
  '/images',
  authenticate,
  authorize('owner'),
  uploadImage,
  validateRequest(createWorkspaceImageSchema),
  workspaceImagesController.create,
);

router.patch(
  '/images/:imageId/primary',
  authenticate,
  authorize('owner'),
  validateRequest(imageIdParamSchema, 'params'),
  workspaceImagesController.markPrimary,
);

router.delete(
  '/images/:imageId',
  authenticate,
  authorize('owner'),
  validateRequest(imageIdParamSchema, 'params'),
  workspaceImagesController.deleteImage,
);

export default router;
