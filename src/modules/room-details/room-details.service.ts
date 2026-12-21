import type { RoomDetails } from '../../types/room-details.types';
import { todayInTimezone } from '../../utils/date';
import { roomAvailabilitiesService } from '../room-availabilities/room-availabilities.service';
import { roomFeaturesService } from '../room-features/room-features.service';
import { roomUnavailabilitiesService } from '../room-unavailabilities/room-unavailabilities.service';
import { roomsService } from '../rooms/rooms.service';
import { workspacesService } from '../workspaces/workspaces.service';

export const roomDetailsService = {
  async getOrThrow(ownerId: string, roomId: string): Promise<RoomDetails> {
    const room = await roomsService.getOrThrow(ownerId, roomId);
    const workspace = await workspacesService.getByOwnerOrThrow(ownerId);
    const todayDate = todayInTimezone(workspace.timezone);

    const [features, availabilities, unavailabilities] = await Promise.all([
      roomFeaturesService.getAllByRoomId(room.id),
      roomAvailabilitiesService.getAllByRoomId(room.id),
      roomUnavailabilitiesService.getUpcomingByRoomId(room.id, todayDate),
    ]);

    return { ...room, features, availabilities, unavailabilities };
  },

  async getOrThrowForAdmin(roomId: string): Promise<RoomDetails> {
    const room = await roomsService.getOrThrowForAdmin(roomId);
    const workspace = await workspacesService.getOrThrowForAdmin(room.workspaceId);
    const todayDate = todayInTimezone(workspace.timezone);

    const [features, availabilities, unavailabilities] = await Promise.all([
      roomFeaturesService.getAllByRoomId(room.id),
      roomAvailabilitiesService.getAllByRoomId(room.id),
      roomUnavailabilitiesService.getUpcomingByRoomId(room.id, todayDate),
    ]);

    return { ...room, features, availabilities, unavailabilities };
  },
};
