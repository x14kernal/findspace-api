import { db } from '../../prisma/db';
import type { DbClient } from '../../types/common';
import type { NewNotification, Notification } from '../../types/notification.types';

export const notificationsRepository = {
  create(data: NewNotification, client: DbClient = db) {
    return client.orm.public.Notification.create(data);
  },

  async findByIdForRecipient(recipientId: string, notificationId: string, client: DbClient = db) {
    const item = await client.orm.public.Notification.where({
      id: notificationId,
      recipientId,
    }).first();

    return item ? (item as Notification) : null;
  },

  async markRead(recipientId: string, notificationId: string, now: Date, client: DbClient = db) {
    const item = await client.orm.public.Notification.where({
      id: notificationId,
      recipientId,
    }).update({ readAt: now });

    return item ? (item as Notification) : null;
  },

  async findByRecipient(
    recipientId: string,
    page: number,
    limit: number,
    client: DbClient = db,
  ): Promise<Notification[]> {
    const items = await client.orm.public.Notification.where({ recipientId })
      .orderBy([(n) => n.createdAt.desc(), (n) => n.id.desc()])
      .offset((page - 1) * limit)
      .limit(limit)
      .all()
      .toArray();

    return items as Notification[];
  },

  async countByRecipient(recipientId: string, client: DbClient = db) {
    const result = await client.orm.public.Notification.where({ recipientId }).aggregate((agg) => ({
      total: agg.count(),
    }));
    return result.total;
  },
};
