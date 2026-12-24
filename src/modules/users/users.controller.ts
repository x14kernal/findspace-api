import type { Request, Response } from 'express';
import { usersService } from './users.service';
import { ERROR_CODES, SUCCESS_CODES } from '../../i18n';
import {
  sendSuccess,
  sendSuccessWithMeta,
  sendSuccessWithoutData,
} from '../../responses/response-helpers';
import { profilesService } from './profiles.service';
import { toMeResponse, toUsersPageResponse } from './users.mapper';
import { BadRequestError } from '../../errors/bad-request.error';
import { REFRESH_COOKIE, refreshCookieOptions } from '../../utils/cookies';
import { authService } from '../auth/auth.service';

export const usersController = {
  async getMe(req: Request, res: Response) {
    const data = await usersService.getMeOrThrow(req.user!.id);
    sendSuccess(res, toMeResponse(data), {
      status: 200,
      code: SUCCESS_CODES.PROFILE_FETCHED,
    });
  },

  async createProfile(req: Request, res: Response) {
    await profilesService.create(req.user!.id, req.body);
    const data = await usersService.getMeOrThrow(req.user!.id);
    sendSuccess(res, toMeResponse(data), {
      status: 201,
      code: SUCCESS_CODES.PROFILE_CREATED,
    });
  },

  async updateProfile(req: Request, res: Response) {
    await profilesService.update(req.user!.id, req.body);
    const data = await usersService.getMeOrThrow(req.user!.id);
    sendSuccess(res, toMeResponse(data), {
      status: 200,
      code: SUCCESS_CODES.PROFILE_UPDATED,
    });
  },

  async updateAvatar(req: Request, res: Response) {
    if (!req.file) throw new BadRequestError('The file is missed.', ERROR_CODES.FILE_MISSING);
    await profilesService.updateAvatar(req.user!.id, req.file.buffer);
    const data = await usersService.getMeOrThrow(req.user!.id);
    sendSuccess(res, toMeResponse(data), {
      status: 200,
      code: SUCCESS_CODES.PROFILE_AVATAR_UPDATED,
    });
  },

  async getAllForAdmin(_: Request, res: Response) {
    const data = await usersService.getAllForAdmin(res.locals.query.page, res.locals.query.limit);
    const { users, ...rest } = toUsersPageResponse(data);
    sendSuccessWithMeta(res, users, rest, {
      status: 200,
      code: SUCCESS_CODES.USERS_FETCHED,
    });
  },

  async getOneForAdmin(_: Request, res: Response) {
    const data = await usersService.getOneForAdmin(res.locals.params.userId);
    sendSuccess(res, toMeResponse(data), {
      status: 200,
      code: SUCCESS_CODES.USER_FETCHED,
    });
  },

  async deleteOneForAdmin(req: Request, res: Response) {
    await usersService.deleteOneForAdmin(res.locals.params.userId, req.user!);
    sendSuccessWithoutData(res, {
      status: 200,
      code: SUCCESS_CODES.USER_DELETED,
    });
  },

  async deleteMe(req: Request, res: Response) {
    await usersService.deleteMe(req.user!.id);
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
    sendSuccessWithoutData(res, {
      status: 200,
      code: SUCCESS_CODES.USER_DELETED,
    });
  },
};
