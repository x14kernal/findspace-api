import { db } from '../../prisma/db';
import type { DbClient } from '../../types/common';
import { workspaceImagesRepository } from './workspace-images.repository';

export async function getImageUrls(workspaceId: string, client: DbClient = db): Promise<string[]> {
  const images = await workspaceImagesRepository.findAllByWorkspaceId(workspaceId, client);
  return images.map((image) => image.url);
}
