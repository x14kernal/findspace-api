import type { RoomAvailability, RoomAvailabilityResponse } from './room-availability.types';
import type { RoomFeatureResponse, RoomFeatureWithFeature } from './room-feature.types';
import type { Room } from './room.types';
import type { WorkspaceAvailability } from './workspace-availability.types';
import type { WorkspaceWithLocation } from './workspace.types';

export type PublicRoomListItem = Room & { workspace: WorkspaceWithLocation };

// what the service returns
export type PublicRoomsPage = {
  items: PublicRoomListItem[];
  page: number;
  limit: number;
  total: number;
};

export type PublicRoomListItemResponse = {
  id: string;
  code: string;
  name: string | null;
  description: string | null;
  pricePerHour: string;
  capacity: number;
  floorNumber: number;
  widthM: string;
  lengthM: string;
  workspace: { name: string; slug: string };
  location: {
    city: string | null;
    area: string | null;
    country: { name: string; iso2Code: string };
  };
};

// what the client gets
export type PublicRoomsPageResponse = {
  items: PublicRoomListItemResponse[];
  page: number;
  limit: number;
  total: number;
};

export type OpeningHour = Pick<RoomAvailability, 'dayOfWeek' | 'startAt' | 'endAt'>;

// what the service returns
export type PublicRoomDetails = PublicRoomListItem & {
  openingHours: OpeningHour[];
  features: RoomFeatureWithFeature[];
};

// what the client gets
export type PublicRoomDetailsResponse = Omit<PublicRoomListItemResponse, 'workspace'> & {
  workspace: { name: string; slug: string; description: string | null; timezone: string };
  openingHours: RoomAvailabilityResponse[];
  features: RoomFeatureResponse[];
};

export type PublicRoomRow = PublicRoomListItem & {
  workspace: { availabilities: WorkspaceAvailability[] };
  availabilities: RoomAvailability[];
  roomFeatures: RoomFeatureWithFeature[];
};
