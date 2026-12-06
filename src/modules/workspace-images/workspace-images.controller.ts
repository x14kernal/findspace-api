import type { Request, Response } from 'express';
import { BadRequestError } from '../../errors/bad-request.error';
import { ERROR_CODES, SUCCESS_CODES } from '../../i18n';
import { sendSuccess, sendSuccessWithoutData } from '../../responses/response-helpers';
import { workspaceImagesService } from './workspace-images.service';
import { toWorkspaceImageResponse } from './workspace-images.mapper';

export const workspaceImagesController = {
  async create(req: Request, res: Response) {
    if (!req.file) throw new BadRequestError('The file is missed.', ERROR_CODES.FILE_MISSING);
    const data = await workspaceImagesService.create(req.user!.id, req.file.buffer, req.body);
    sendSuccess(res, toWorkspaceImageResponse(data), {
      status: 201,
      code: SUCCESS_CODES.WORKSPACE_IMAGE_ADDED,
    });
  },

  async markPrimary(req: Request, res: Response) {
    const data = await workspaceImagesService.markPrimary(req.user!.id, res.locals.params.imageId);
    sendSuccess(res, toWorkspaceImageResponse(data), {
      status: 200,
      code: SUCCESS_CODES.WORKSPACE_IMAGE_PRIMARY_UPDATED,
    });
  },

  async deleteImage(req: Request, res: Response) {
    await workspaceImagesService.deleteImage(req.user!.id, res.locals.params.imageId);
    sendSuccessWithoutData(res, {
      status: 200,
      code: SUCCESS_CODES.WORKSPACE_IMAGE_DELETED,
    });
  },
};
