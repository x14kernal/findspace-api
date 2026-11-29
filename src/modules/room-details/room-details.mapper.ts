import type { RoomDetails, RoomDetailsResponse } from '../../types/room-details.types';
import { toRoomAvailabilityResponse } from '../room-availabilities/room-availabilities.mapper';
import { toRoomFeatureResponse } from '../room-features/room-features.mapper';
import { toRoomUnavailabilityResponse } from '../room-unavailabilities/room-unavailabilities.mapper';
import { toRoomResponse } from '../rooms/rooms.mapper';

export function toRoomDetailsResponse(roomDetails: RoomDetails): RoomDetailsResponse {
  const { features, availabilities, unavailabilities, ...rest } = roomDetails;
  return {
    ...toRoomResponse(rest),
    features: features.map((f) => toRoomFeatureResponse(f)),
    availabilities: availabilities.map((a) => toRoomAvailabilityResponse(a)),
    unavailabilities: unavailabilities.map((u) => toRoomUnavailabilityResponse(u)),
  };
}
