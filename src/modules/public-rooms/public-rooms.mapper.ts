import type {
  PublicRoomDetails,
  PublicRoomDetailsResponse,
  PublicRoomListItem,
  PublicRoomListItemResponse,
  PublicRoomsPage,
  PublicRoomsPageResponse,
} from '../../types/public-room.types';
import {
  toRoomAvailabilitiesResponse,
  toRoomAvailabilityResponse,
} from '../room-availabilities/room-availabilities.mapper';
import { toRoomFeatureResponse } from '../room-features/room-features.mapper';

export function toPublicRoomListItemResponse(data: PublicRoomListItem): PublicRoomListItemResponse {
  return {
    id: data.id,
    code: data.code,
    name: data.name,
    description: data.description,
    pricePerHour: data.pricePerHour,
    capacity: data.capacity,
    floorNumber: data.floorNumber,
    widthM: data.widthM,
    lengthM: data.lengthM,
    workspace: { name: data.workspace.name, slug: data.workspace.slug },
    location: {
      city: data.workspace.location.city,
      area: data.workspace.location.area,
      country: {
        name: data.workspace.location.country.name,
        iso2Code: data.workspace.location.country.iso2Code,
      },
    },
  };
}

export function toPublicRoomsPageResponse(data: PublicRoomsPage): PublicRoomsPageResponse {
  return {
    items: data.items.map((i) => toPublicRoomListItemResponse(i)),
    page: data.page,
    limit: data.limit,
    total: data.total,
  };
}

export function toPublicRoomDetailsResponse(data: PublicRoomDetails): PublicRoomDetailsResponse {
  const { features, openingHours, ...rest } = data;
  const roomListItem = toPublicRoomListItemResponse(rest);
  const { workspace, ...room } = roomListItem;

  return {
    ...room,
    openingHours: openingHours.map((h) => toRoomAvailabilityResponse(h)),
    features: features.map((f) => toRoomFeatureResponse(f)),
    workspace: {
      name: workspace.name,
      slug: workspace.slug,
      description: data.workspace.description,
      timezone: data.workspace.timezone,
    },
  };
}
