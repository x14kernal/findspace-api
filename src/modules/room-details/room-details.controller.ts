import type { Request, Response } from 'express';
import { sendSuccess } from '../../responses/response-helpers';
import { roomDetailsService } from './room-details.service';
import { toRoomDetailsResponse } from './room-details.mapper';
import { SUCCESS_CODES } from '../../i18n';

export const roomDetailsController = {
  async getOne(req: Request, res: Response) {
    const data = await roomDetailsService.getOrThrow(req.user!.id, res.locals.params.roomId);
    return sendSuccess(res, toRoomDetailsResponse(data), {
      status: 200,
      code: SUCCESS_CODES.ROOM_FETCHED,
    });
  },

  async getOneForAdmin(req: Request, res: Response) {
    const data = await roomDetailsService.getOrThrowForAdmin(res.locals.params.roomId);
    return sendSuccess(res, toRoomDetailsResponse(data), {
      status: 200,
      code: SUCCESS_CODES.ROOM_FETCHED,
    });
  },
};
