import z from 'zod';

export const imageIdParamSchema = z.object({ imageId: z.uuid() });

export const createWorkspaceImageSchema = z.object({
  altText: z.string().trim().min(1).max(200).optional(),
});
