import { NotFoundError } from '../../errors/not-found.error';
import { ERROR_CODES } from '../../i18n';
import type { DbClient } from '../../types/common';
import type { NotificationType } from '../../types/notification.types';
import { notificationsRepository } from './notifications.repository';

const MESSAGES: Record<NotificationType, string> = {
  BOOKING_CREATED: 'You have a new booking.',
  BOOKING_CONFIRMED: 'Your booking is confirmed.',
  BOOKING_CANCELLED_BY_OWNER: 'The owner cancelled your booking.',
  BOOKING_CANCELLED_BY_CUSTOMER: 'A customer cancelled a booking.',
};

export const notificationsService = {
  async getMine(userId: string, page: number, limit: number) {
    const [notifications, total] = await Promise.all([
      notificationsRepository.findByRecipient(userId, page, limit),
      notificationsRepository.countByRecipient(userId),
    ]);
    return { notifications, page, limit, total };
  },

  async markRead(recipientId: string, notificationId: string) {
    const notification = await notificationsRepository.findByIdForRecipient(
      recipientId,
      notificationId,
    );

    if (!notification) {
      throw new NotFoundError('Notification not found!', ERROR_CODES.NOTIFICATION_NOT_FOUND);
    }

    if (notification.readAt) return notification;

    const updated = await notificationsRepository.markRead(recipientId, notificationId, new Date());

    if (!updated) {
      throw new NotFoundError('Notification not found!', ERROR_CODES.NOTIFICATION_NOT_FOUND);
    }

    return updated;
  },

  notify(recipientId: string, type: NotificationType, bookingId: string, client: DbClient) {
    return notificationsRepository.create(
      {
        recipientId,
        type,
        message: MESSAGES[type],
        data: { bookingId },
      },
      client,
    );
  },
};
