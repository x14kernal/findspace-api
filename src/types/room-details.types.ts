import type { RoomAvailability, RoomAvailabilityResponse } from './room-availability.types';
import type { RoomFeatureResponse, RoomFeatureWithFeature } from './room-feature.types';
import type { RoomUnavailability, RoomUnavailabilityResponse } from './room-unavailability.types';
import type { Room, RoomResponse } from './room.types';

export type RoomDetails = Room & {
  availabilities: RoomAvailability[];
  unavailabilities: RoomUnavailability[];
  features: RoomFeatureWithFeature[];
};

export type RoomDetailsResponse = RoomResponse & {
  availabilities: RoomAvailabilityResponse[];
  unavailabilities: RoomUnavailabilityResponse[];
  features: RoomFeatureResponse[];
};
