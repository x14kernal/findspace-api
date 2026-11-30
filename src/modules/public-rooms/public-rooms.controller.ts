import type { Request, Response } from 'express';
import { publicRoomsService } from './public-rooms.service';
import { toPublicRoomDetailsResponse, toPublicRoomsPageResponse } from './public-rooms.mapper';
import { sendSuccess, sendSuccessWithMeta } from '../../responses/response-helpers';
import { SUCCESS_CODES } from '../../i18n';

export const publicRoomsController = {
  async getAll(_: Request, res: Response) {
    const data = await publicRoomsService.getAll(res.locals.query.page, res.locals.query.limit);
    const { items, ...rest } = toPublicRoomsPageResponse(data);
    sendSuccessWithMeta(res, items, rest, { status: 200, code: SUCCESS_CODES.ROOMS_FETCHED });
  },

  async getOne(_: Request, res: Response) {
    const data = await publicRoomsService.getOne(res.locals.params.roomId);
    sendSuccess(res, toPublicRoomDetailsResponse(data), {
      status: 200,
      code: SUCCESS_CODES.ROOM_FETCHED,
    });
  },
};
