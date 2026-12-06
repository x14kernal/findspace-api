import type z from 'zod';
import type { createWorkspaceImageSchema } from '../schemas/workspace-image.schema';
import type { Exact } from './common';

export type CreateWorkspaceImageInput = Exact<z.infer<typeof createWorkspaceImageSchema>>;
export type CreateWorkspaceImageRow = CreateWorkspaceImageInput & {
  workspaceId: string;
  url: string;
  isPrimary: boolean;
};

export type WorkspaceImage = {
  id: string;
  workspaceId: string;
  url: string;
  altText: string | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type WorkspaceImageResponse = Pick<WorkspaceImage, 'id' | 'url' | 'altText' | 'isPrimary'>;
