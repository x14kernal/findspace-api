import type { Request, Response } from 'express';
import { bookingsService } from './bookings.service';
import { sendSuccess } from '../../responses/response-helpers';
import { toBookingResponse } from './bookings.mapper';
import { SUCCESS_CODES } from '../../i18n';

export const bookingsController = {
  async create(req: Request, res: Response) {
    const booking = await bookingsService.create(req.user!.id, req.body);
    sendSuccess(res, toBookingResponse(booking), {
      status: 201,
      code: SUCCESS_CODES.BOOKING_CREATED,
    });
  },
};
