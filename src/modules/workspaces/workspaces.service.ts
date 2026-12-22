import { randomBytes } from 'node:crypto';
import { ConflictError } from '../../errors/conflict.error';
import { ERROR_CODES } from '../../i18n';
import { db } from '../../prisma/db';
import type {
  CreateWorkspaceInput,
  NewWorkspaceRow,
  UpdateWorkspaceInput,
  Workspace,
  WorkspacesPage,
  WorkspaceWithLocation,
} from '../../types/workspace.types';
import { slugify } from '../../utils/slugify';
import { locationsService } from '../locations/locations.service';
import { workspacesRepository } from './workspaces.repository';
import { NotFoundError } from '../../errors/not-found.error';
import { assertFloorCountFitsRooms } from '../rooms/rooms.rules';
import { bookingsService } from '../bookings/bookings.service';
import { getImageUrls } from '../workspace-images/workspace-images.rules';
import { storage } from '../../integrations/storage/storage.client';

export const workspacesService = {
  async getByOwnerOrThrow(ownerId: string): Promise<Workspace> {
    const workspace = await workspacesRepository.findByOwnerId(ownerId);
    if (!workspace)
      throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
    return workspace;
  },
  async getWithLocationByOwnerOrThrow(ownerId: string): Promise<WorkspaceWithLocation> {
    const workspace = await workspacesRepository.findByOwnerIdWithLocation(ownerId);
    if (!workspace)
      throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
    return workspace;
  },
  async createForOwner(
    ownerId: string,
    data: CreateWorkspaceInput,
  ): Promise<WorkspaceWithLocation> {
    const base = slugify(data.name) || 'workspace';
    const slug = `${base}-${randomBytes(3).toString('hex')}`;

    try {
      return await db.transaction(async (tx) => {
        const ownerHasOne = await workspacesRepository.findByOwnerId(ownerId, tx);
        if (ownerHasOne) {
          throw new ConflictError(
            'The owner already has a workspace.',
            ERROR_CODES.WORKSPACE_OWNER_ALREADY_HAS_ONE,
          );
        }
        const { location, ...rest } = data;
        const locationId = (await locationsService.create(location, tx)).id;
        const newWordpaceRow: NewWorkspaceRow = {
          ...rest,
          ownerId,
          slug,
          locationId,
          status: 'active',
        };

        await workspacesRepository.create(newWordpaceRow, tx);
        const workspace = await workspacesRepository.findByOwnerIdWithLocation(ownerId, tx);
        if (!workspace)
          throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
        return workspace;
      });
    } catch (error) {
      console.log(error);
      throw error;
    }
  },
  async updateForOwner(
    ownerId: string,
    data: UpdateWorkspaceInput,
  ): Promise<WorkspaceWithLocation> {
    return await db.transaction(async (tx) => {
      const ownerWorkspace = await workspacesRepository.findByOwnerId(ownerId, tx);
      if (!ownerWorkspace) {
        throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
      }

      if (data.floorCount !== undefined) {
        await assertFloorCountFitsRooms(ownerWorkspace.id, data.floorCount, tx);
      }

      const { location, ...updateWordpaceRow } = data;

      if (location && Object.keys(location).length > 0) {
        await locationsService.update(ownerWorkspace.locationId, location, tx);
      }

      if (Object.keys(updateWordpaceRow).length > 0) {
        const updated = await workspacesRepository.update(ownerWorkspace.id, updateWordpaceRow, tx);
        if (!updated)
          throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
      }

      const workspace = await workspacesRepository.findByOwnerIdWithLocation(ownerId, tx);
      if (!workspace) {
        throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
      }

      return workspace;
    });
  },
  async deleteOne(ownerId: string): Promise<void> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);

    const hasBookings = await bookingsService.hasAnyForOwner(ownerId);

    if (hasBookings) {
      throw new ConflictError(
        'Can not delete this workspace due to have bookings.',
        ERROR_CODES.WORKSPACE_HAS_BOOKINGS,
      );
    }

    const imageUrls = await getImageUrls(workspace.id);

    const deleted = await workspacesRepository.remove(workspace.id, ownerId);

    if (!deleted) {
      throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
    }

    await Promise.allSettled(imageUrls.map((url) => storage.remove(storage.getKeyFromUrl(url)!)));
  },

  async getOrThrowForAdmin(workspaceId: string): Promise<WorkspaceWithLocation> {
    const workspace = await workspacesRepository.findById(workspaceId);
    if (!workspace)
      throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
    return workspace;
  },

  async getAllForAdmin(page: number, limit: number): Promise<WorkspacesPage> {
    const [workspaces, total] = await Promise.all([
      workspacesRepository.findWorkspacesForAdmin(page, limit),
      workspacesRepository.countWorkspacesForAdmin(),
    ]);

    return { workspaces, page, total, limit };
  },

  async deleteOneForAdmin(workspaceId: string): Promise<void> {
    const workspace = await workspacesService.getOrThrowForAdmin(workspaceId);

    const hasBookings = await bookingsService.hasAnyForOwner(workspace.ownerId);

    if (hasBookings) {
      throw new ConflictError(
        'Can not delete this workspace due to have bookings.',
        ERROR_CODES.WORKSPACE_HAS_BOOKINGS,
      );
    }

    const imageUrls = await getImageUrls(workspace.id);

    const deleted = await workspacesRepository.remove(workspace.id, workspace.ownerId);

    if (!deleted) {
      throw new NotFoundError('The workspace not found.', ERROR_CODES.WORKSPACE_NOT_FOUND);
    }

    await Promise.allSettled(imageUrls.map((url) => storage.remove(storage.getKeyFromUrl(url)!)));
  },

  async hasWorkspaceForUser(userId: string): Promise<boolean> {
    const workspace = await workspacesRepository.findByOwnerId(userId);
    return workspace !== null;
  },
};
