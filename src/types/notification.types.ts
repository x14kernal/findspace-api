import type { Exact } from './common';

export type BookingNotificationType =
  | 'BOOKING_CREATED'
  | 'BOOKING_CONFIRMED'
  | 'BOOKING_CANCELLED_BY_OWNER'
  | 'BOOKING_CANCELLED_BY_CUSTOMER';

export type NotificationType = BookingNotificationType;

export type NewNotification = {
  recipientId: string;
  message: string;
} & { type: BookingNotificationType; data: { bookingId: string } };

export type Notification = {
  id: string;
  recipientId: string;
  type: NotificationType;
  message: string;
  data: { bookingId: string };
  readAt: Date | null;
  createdAt: Date;
};

export type NotificationResponse = {
  id: string;
  type: NotificationType;
  message: string;
  data: { bookingId: string };
  readAt: string | null;
  createdAt: string;
};

export type NotificationsPage = {
  notifications: Notification[];
  page: number;
  limit: number;
  total: number;
};

export type NotificationsPageResponse = {
  notifications: NotificationResponse[];
  page: number;
  limit: number;
  total: number;
};
