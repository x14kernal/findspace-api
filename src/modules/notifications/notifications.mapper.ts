import type {
  Notification,
  NotificationResponse,
  NotificationsPage,
  NotificationsPageResponse,
} from '../../types/notification.types';

export function toNotificationResponse(data: Notification): NotificationResponse {
  return {
    id: data.id,
    message: data.message,
    type: data.type,
    readAt: data.readAt?.toISOString() ?? null,
    createdAt: data.createdAt?.toISOString() ?? null,
    data: data.data,
  };
}

export function toNotificationsResponse(data: NotificationsPage): NotificationsPageResponse {
  return {
    notifications: data.notifications.map((n) => toNotificationResponse(n)),
    page: data.page,
    limit: data.limit,
    total: data.total,
  };
}
