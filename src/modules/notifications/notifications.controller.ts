import type { Request, Response } from 'express';
import { notificationsService } from './notifications.service';
import { sendSuccess, sendSuccessWithMeta } from '../../responses/response-helpers';
import { SUCCESS_CODES } from '../../i18n';
import { toNotificationResponse, toNotificationsResponse } from './notifications.mapper';

export const notificationsController = {
  async getMine(req: Request, res: Response) {
    const { page, limit } = res.locals.query;
    const data = await notificationsService.getMine(req.user!.id, page, limit);
    const { notifications, ...rest } = toNotificationsResponse(data);
    sendSuccessWithMeta(res, notifications, rest, {
      status: 200,
      code: SUCCESS_CODES.NOTIFICATIONS_FETCHED,
    });
  },

  async markRead(req: Request, res: Response) {
    const data = await notificationsService.markRead(
      req.user!.id,
      res.locals.params.notificationId,
    );

    sendSuccess(res, toNotificationResponse(data), {
      status: 200,
      code: SUCCESS_CODES.NOTIFICATION_READ,
    });
  },
};
