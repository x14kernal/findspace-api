import { BadRequestError } from '../../errors/bad-request.error';
import { ConflictError } from '../../errors/conflict.error';
import { NotFoundError } from '../../errors/not-found.error';
import { ERROR_CODES } from '../../i18n';
import type { CreateRoomInput, Room, RoomsPage, UpdateRoomInput } from '../../types/room.types';
import { bookingsService } from '../bookings/bookings.service';
import { workspacesService } from '../workspaces/workspaces.service';
import { roomsRepository } from './rooms.repository';

export const roomsService = {
  async getAllOrThrow(ownerId: string): Promise<Room[]> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    return roomsRepository.findAllByWorkspaceId(workspace.id);
  },

  async getOrThrow(ownerId: string, roomId: string): Promise<Room> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    const room = await roomsRepository.findByIdAndWorkspaceId(roomId, workspace.id);
    if (!room) {
      throw new NotFoundError('The room not found.', ERROR_CODES.ROOM_NOT_FOUND);
    }
    return room;
  },

  async create(ownerId: string, data: CreateRoomInput): Promise<Room> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    if (data.floorNumber > workspace.floorCount) {
      throw new BadRequestError(
        'The room floor number must not be greater than the workspace floor count.',
        ERROR_CODES.ROOM_FLOOR_EXCEEDS_WORKSPACE,
      );
    }

    const sameCode = await roomsRepository.findByCodeAndWorkspaceId(data.code, workspace.id);
    if (sameCode) {
      throw new ConflictError(
        'The room code already exists.',
        ERROR_CODES.ROOM_CODE_ALREADY_EXISTS,
      );
    }

    return roomsRepository.create({ ...data, workspaceId: workspace.id });
  },

  async updateForOwner(ownerId: string, roomId: string, data: UpdateRoomInput): Promise<Room> {
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    const room = await roomsRepository.findByIdAndWorkspaceId(roomId, workspace.id);

    if (!room) {
      throw new NotFoundError('The room not found.', ERROR_CODES.ROOM_NOT_FOUND);
    }

    if (Object.keys(data).length <= 0) return room;

    if (data.floorNumber && data.floorNumber > workspace.floorCount) {
      throw new BadRequestError(
        'The room floor number must not be greater than the workspace floor count.',
        ERROR_CODES.ROOM_FLOOR_EXCEEDS_WORKSPACE,
      );
    }

    if (data.code) {
      const roomWithSameCode = await roomsRepository.findByCodeAndWorkspaceId(
        data.code,
        workspace.id,
      );
      if (roomWithSameCode && roomWithSameCode.id !== roomId) {
        throw new ConflictError(
          'The room code already exists.',
          ERROR_CODES.ROOM_CODE_ALREADY_EXISTS,
        );
      }
    }

    const updated = await roomsRepository.update(roomId, workspace.id, data);

    if (!updated) {
      throw new NotFoundError('The room not found.', ERROR_CODES.ROOM_NOT_FOUND);
    }

    return updated;
  },

  async deleteOne(ownerId: string, roomId: string): Promise<void> {
    const room = await roomsService.getOrThrow(ownerId, roomId);

    if (await bookingsService.hasAnyForRoom(room.id)) {
      throw new ConflictError(
        'Can not delete this room due to have bookings',
        ERROR_CODES.ROOM_HAS_BOOKINGS,
      );
    }

    const deleted = await roomsRepository.remove(room.id, room.workspaceId);

    if (!deleted) throw new NotFoundError('The room not found.', ERROR_CODES.ROOM_NOT_FOUND);
  },

  async getAllForAdmin(page: number, limit: number): Promise<RoomsPage> {
    const [rooms, total] = await Promise.all([
      roomsRepository.findRoomsForAdmin(page, limit),
      roomsRepository.countRoomsForAdmin(),
    ]);

    return { rooms, page, total, limit };
  },

  async getOrThrowForAdmin(roomId: string): Promise<Room> {
    const room = await roomsRepository.findById(roomId);
    if (!room) {
      throw new NotFoundError('The room not found.', ERROR_CODES.ROOM_NOT_FOUND);
    }
    return room;
  },

  async deleteOneForAdmin(roomId: string): Promise<void> {
    const room = await roomsService.getOrThrowForAdmin(roomId);

    if (await bookingsService.hasAnyForRoom(room.id)) {
      throw new ConflictError(
        'Can not delete this room due to have bookings',
        ERROR_CODES.ROOM_HAS_BOOKINGS,
      );
    }

    const deleted = await roomsRepository.remove(room.id, room.workspaceId);

    if (!deleted) throw new NotFoundError('The room not found.', ERROR_CODES.ROOM_NOT_FOUND);
  },
};
