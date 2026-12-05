import { NotFoundError } from '../../errors/not-found.error';
import { ERROR_CODES } from '../../i18n';
import type {
  ListPublicRoomsFilters,
  ListPublicRoomsQuery,
  PublicRoomDetails,
  PublicRoomsPage,
} from '../../types/public-room.types';
import { publicRoomsRepository } from './public-rooms.repository';
import { getEffectiveHours } from './public-rooms.rules';

export const publicRoomsService = {
  async getAll(
    filters: ListPublicRoomsFilters,
    sort: ListPublicRoomsQuery['sort'],
    page: number,
    limit: number,
  ): Promise<PublicRoomsPage> {
    const [items, total] = await Promise.all([
      publicRoomsRepository.findPage(filters, sort, page, limit),
      publicRoomsRepository.count(filters),
    ]);

    return { items, page, limit, total };
  },

  async getOne(roomId: string): Promise<PublicRoomDetails> {
    const room = await publicRoomsRepository.findOne(roomId);
    if (!room) throw new NotFoundError('The room not found.', ERROR_CODES.ROOM_NOT_FOUND);

    return {
      ...room,
      openingHours: getEffectiveHours(room.availabilities, room.workspace.availabilities),
      features: room.roomFeatures,
    };
  },
};
