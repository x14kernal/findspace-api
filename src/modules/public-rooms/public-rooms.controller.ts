import type { Request, Response } from 'express';
import { publicRoomsService } from './public-rooms.service';
import { toPublicRoomDetailsResponse, toPublicRoomsPageResponse } from './public-rooms.mapper';
import { sendSuccess, sendSuccessWithMeta } from '../../responses/response-helpers';
import { SUCCESS_CODES } from '../../i18n';
import type { ListPublicRoomsQuery } from '../../types/public-room.types';

export const publicRoomsController = {
  async getAll(_: Request, res: Response) {
    const { page, limit, sort, ...filters }: ListPublicRoomsQuery = res.locals.query;
    const data = await publicRoomsService.getAll(filters, sort, page, limit);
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
