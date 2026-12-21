import type { Request, Response } from 'express';
import { bookingsService } from './bookings.service';
import { sendSuccess, sendSuccessWithMeta } from '../../responses/response-helpers';
import {
  toBookingResponse,
  toBookingWithRoomResponse,
  toBookingsPageResponse,
} from './bookings.mapper';
import { SUCCESS_CODES } from '../../i18n';
import type { ListBookingQuery } from '../../types/booking.types';

export const bookingsController = {
  async create(req: Request, res: Response) {
    const booking = await bookingsService.create(req.user!.id, req.body);
    sendSuccess(res, toBookingResponse(booking), {
      status: 201,
      code: SUCCESS_CODES.BOOKING_CREATED,
    });
  },

  async listMine(req: Request, res: Response) {
    const { page, limit }: ListBookingQuery = res.locals.query;
    const data = await bookingsService.getMine(req.user!.id, page, limit);
    const { bookings, ...rest } = toBookingsPageResponse(data);
    sendSuccessWithMeta(res, bookings, rest, { status: 200, code: SUCCESS_CODES.BOOKINGS_FETCHED });
  },

  async getOneMine(req: Request, res: Response) {
    const data = await bookingsService.getOneMine(req.user!.id, res.locals.params.bookingId);
    sendSuccess(res, toBookingWithRoomResponse(data), {
      status: 200,
      code: SUCCESS_CODES.BOOKING_FETCHED,
    });
  },

  async cancelMine(req: Request, res: Response) {
    const data = await bookingsService.cancelMine(req.user!.id, res.locals.params.bookingId);
    sendSuccess(res, toBookingWithRoomResponse(data), {
      status: 200,
      code: SUCCESS_CODES.BOOKING_CANCELLED,
    });
  },

  async listForOwner(req: Request, res: Response) {
    const { page, limit }: ListBookingQuery = res.locals.query;
    const data = await bookingsService.getAllForOwner(req.user!.id, page, limit);
    const { bookings, ...rest } = toBookingsPageResponse(data);
    sendSuccessWithMeta(res, bookings, rest, { status: 200, code: SUCCESS_CODES.BOOKINGS_FETCHED });
  },

  async getOneForOwner(req: Request, res: Response) {
    const data = await bookingsService.getOneForOwner(req.user!.id, res.locals.params.bookingId);
    sendSuccess(res, toBookingWithRoomResponse(data), {
      status: 200,
      code: SUCCESS_CODES.BOOKING_FETCHED,
    });
  },

  async confirmForOwner(req: Request, res: Response) {
    const data = await bookingsService.confirmForOwner(req.user!.id, res.locals.params.bookingId);
    sendSuccess(res, toBookingWithRoomResponse(data), {
      status: 200,
      code: SUCCESS_CODES.BOOKING_CONFIRMED,
    });
  },

  async cancelForOwner(req: Request, res: Response) {
    const data = await bookingsService.cancelForOwner(
      req.user!.id,
      res.locals.params.bookingId,
      req.body,
    );
    sendSuccess(res, toBookingWithRoomResponse(data), {
      status: 200,
      code: SUCCESS_CODES.BOOKING_CANCELLED,
    });
  },

  async listForAdmin(_: Request, res: Response) {
    const { page, limit }: ListBookingQuery = res.locals.query;
    const data = await bookingsService.getAllForAdmin(page, limit);
    const { bookings, ...rest } = toBookingsPageResponse(data);
    sendSuccessWithMeta(res, bookings, rest, { status: 200, code: SUCCESS_CODES.BOOKINGS_FETCHED });
  },

  async getOneForAdmin(_: Request, res: Response) {
    const data = await bookingsService.getOneForAdmin(res.locals.params.bookingId);
    sendSuccess(res, toBookingWithRoomResponse(data), {
      status: 200,
      code: SUCCESS_CODES.BOOKING_FETCHED,
    });
  },
};
