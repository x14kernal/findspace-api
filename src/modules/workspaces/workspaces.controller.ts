import type { Request, Response } from 'express';
import { workspacesService } from './workspaces.service';
import {
  sendSuccess,
  sendSuccessWithMeta,
  sendSuccessWithoutData,
} from '../../responses/response-helpers';
import { toWorkspaceResponse, toWorkspacesPageResponse } from './workspaces.mapper';
import { SUCCESS_CODES } from '../../i18n';

export const workspacesController = {
  async getMine(req: Request, res: Response) {
    const data = await workspacesService.getWithLocationByOwnerOrThrow(req.user!.id);
    sendSuccess(res, toWorkspaceResponse(data), {
      status: 200,
      code: SUCCESS_CODES.WORKSPACE_FETCHED,
    });
  },
  async create(req: Request, res: Response) {
    const data = await workspacesService.createForOwner(req.user!.id, req.body);
    sendSuccess(res, toWorkspaceResponse(data), {
      status: 201,
      code: SUCCESS_CODES.WORKSPACE_CREATED,
    });
  },
  async update(req: Request, res: Response) {
    const data = await workspacesService.updateForOwner(req.user!.id, req.body);
    sendSuccess(res, toWorkspaceResponse(data), {
      status: 200,
      code: SUCCESS_CODES.WORKSPACE_UPDATED,
    });
  },
  async deleteOne(req: Request, res: Response) {
    await workspacesService.deleteOne(req.user!.id);
    sendSuccessWithoutData(res, { status: 200, code: SUCCESS_CODES.WORKSPACE_DELETED });
  },

  async getAllForAdmin(_: Request, res: Response) {
    const data = await workspacesService.getAllForAdmin(
      res.locals.query.page,
      res.locals.query.limit,
    );
    const { workspaces, ...rest } = toWorkspacesPageResponse(data);
    sendSuccessWithMeta(res, workspaces, rest, {
      status: 200,
      code: SUCCESS_CODES.WORKSPACES_FETCHED,
    });
  },

  async getOneForAdmin(_: Request, res: Response) {
    const data = await workspacesService.getOrThrowForAdmin(res.locals.params.workspaceId);
    return sendSuccess(res, toWorkspaceResponse(data), {
      status: 200,
      code: SUCCESS_CODES.WORKSPACE_FETCHED,
    });
  },

  async deleteOneForAdmin(_: Request, res: Response) {
    await workspacesService.deleteOneForAdmin(res.locals.params.workspaceId);
    sendSuccessWithoutData(res, { status: 200, code: SUCCESS_CODES.WORKSPACE_DELETED });
  },
};
