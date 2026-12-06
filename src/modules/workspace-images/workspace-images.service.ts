import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '../../i18n';
import { processWorkspaceImage } from '../../utils/image';
import { storage } from '../../integrations/storage/storage.client';
import type { CreateWorkspaceImageInput, WorkspaceImage } from '../../types/workspace-image.type';
import { workspacesService } from '../workspaces/workspaces.service';
import { workspaceImagesRepository } from './workspace-images.repository';
import { ConflictError } from '../../errors/conflict.error';
import { NotFoundError } from '../../errors/not-found.error';
import { db } from '../../prisma/db';

const MAX_WORKSPACE_IMAGES = 3;

export const workspaceImagesService = {
  async create(
    ownerId: string,
    buffer: Buffer,
    { altText }: CreateWorkspaceImageInput,
  ): Promise<WorkspaceImage> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    const currentImagesCount = await workspaceImagesRepository.countWorkspaceImages(workspace.id);

    if (currentImagesCount >= MAX_WORKSPACE_IMAGES) {
      throw new ConflictError(
        'The workspace already uses the full images capacity',
        ERROR_CODES.WORKSPACE_IMAGES_CAPACITY_IS_USED,
      );
    }

    const body = await processWorkspaceImage(buffer);
    const key = `${workspace.slug}/${randomUUID()}.webp`;
    await storage.upload({ key, body, contentType: 'image/webp' });

    let created: WorkspaceImage;
    try {
      created = await workspaceImagesRepository.create({
        workspaceId: workspace.id,
        isPrimary: currentImagesCount === 0,
        url: storage.getPublicUrl(key),
        ...(altText && { altText }),
      });
    } catch (err) {
      await storage.remove(key);
      throw err;
    }

    return created;
  },

  async markPrimary(ownerId: string, imageId: string): Promise<WorkspaceImage> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    const image = await workspaceImagesRepository.findImageByWorkspaceIdAndId(
      workspace.id,
      imageId,
    );

    if (!image) {
      throw new NotFoundError('The image not found.', ERROR_CODES.WORKSPACE_IMAGE_NOT_FOUND);
    }

    if (image.isPrimary) return image;

    return db.transaction(async (tx) => {
      const currentPrimaryImg = await workspaceImagesRepository.findPrimaryImage(workspace.id, tx);

      if (currentPrimaryImg) {
        await workspaceImagesRepository.unmarkPrimary(currentPrimaryImg.id, tx);
      }

      const updated = await workspaceImagesRepository.markPrimary(image.id, tx);

      if (!updated) {
        throw new NotFoundError('The image not found.', ERROR_CODES.WORKSPACE_IMAGE_NOT_FOUND);
      }

      return updated;
    });
  },

  async deleteImage(ownerId: string, imageId: string): Promise<void> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    const image = await workspaceImagesRepository.findImageByWorkspaceIdAndId(
      workspace.id,
      imageId,
    );

    if (!image) {
      throw new NotFoundError('The image not found.', ERROR_CODES.WORKSPACE_IMAGE_NOT_FOUND);
    }

    const url = await db.transaction(async (tx) => {
      const deleted = await workspaceImagesRepository.remove(image.id, tx);
      if (!deleted) {
        throw new NotFoundError('The image not found.', ERROR_CODES.WORKSPACE_IMAGE_NOT_FOUND);
      }

      // just to mark another image as primary
      if (deleted.isPrimary) {
        const oldestImg = await workspaceImagesRepository.findOldestImage(workspace.id, tx);
        if (oldestImg) await workspaceImagesRepository.markPrimary(oldestImg.id, tx);
      }

      return deleted.url;
    });

    try {
      await storage.remove(storage.getKeyFromUrl(url)!);
    } catch (error) {
      console.log(error);
    }
  },
};
