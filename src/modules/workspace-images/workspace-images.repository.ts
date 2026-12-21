import { db } from '../../prisma/db';
import type { DbClient } from '../../types/common';
import type { CreateWorkspaceImageRow } from '../../types/workspace-image.type';

export const workspaceImagesRepository = {
  findOldestImage(workspaceId: string, client: DbClient = db) {
    return client.orm.public.Image.where({ workspaceId })
      .orderBy([(i) => i.createdAt.asc(), (i) => i.id.asc()])
      .first();
  },

  findImageByWorkspaceIdAndId(workspaceId: string, imageId: string, client: DbClient = db) {
    return client.orm.public.Image.where({ id: imageId, workspaceId }).first();
  },

  findPrimaryImage(workspaceId: string, client: DbClient = db) {
    return client.orm.public.Image.where({ workspaceId, isPrimary: true }).first();
  },

  findAllByWorkspaceId(workspaceId: string, client: DbClient = db) {
    return client.orm.public.Image.where({ workspaceId }).all().toArray();
  },

  async countWorkspaceImages(workspaceId: string, client: DbClient = db) {
    const res = await client.orm.public.Image.where({ workspaceId }).aggregate((a) => ({
      total: a.count(),
    }));
    return res.total;
  },

  create(data: CreateWorkspaceImageRow, client: DbClient = db) {
    return client.orm.public.Image.create(data);
  },

  markPrimary(id: string, client: DbClient = db) {
    return client.orm.public.Image.where({ id }).update({ isPrimary: true });
  },

  unmarkPrimary(id: string, client: DbClient = db) {
    return client.orm.public.Image.where({ id }).update({ isPrimary: false });
  },

  remove(id: string, client: DbClient = db) {
    return client.orm.public.Image.where({ id }).delete();
  },
};
