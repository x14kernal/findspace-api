import type { WorkspaceImage, WorkspaceImageResponse } from '../../types/workspace-image.type';

export function toWorkspaceImageResponse(img: WorkspaceImage): WorkspaceImageResponse {
  return {
    id: img.id,
    url: img.url,
    altText: img.altText,
    isPrimary: img.isPrimary,
  };
}

export function toWorkspaceImagesResponse(imgs: WorkspaceImage[]): {
  images: WorkspaceImageResponse[];
} {
  return {
    images: imgs.map((i) => toWorkspaceImageResponse(i)),
  };
}
