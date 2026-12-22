import type { ProfileResponse, ProfileWithLocation } from '../../types/profile.types';
import type {
  UsersPageResponse,
  MeResponse,
  User,
  UserResponse,
  UsersPage,
  UserWithProfile,
} from '../../types/user.types';
import { toLocationResponse } from '../locations/locations.mapper';

export const toUserResponse = ({ id, email, role }: User): UserResponse => {
  return { id, email, role };
};

export const toProfileResponse = ({
  firstName,
  lastName,
  bio,
  avatarUrl,
  phoneNumber,
  location,
}: ProfileWithLocation): ProfileResponse => {
  return {
    firstName,
    lastName,
    bio,
    avatarUrl,
    phoneNumber,
    location: toLocationResponse(location),
  };
};

export const toMeResponse = ({ id, email, role, profile }: UserWithProfile): MeResponse => {
  return {
    id,
    email,
    role,
    profile: profile ? toProfileResponse(profile) : null,
  };
};

export function toUsersPageResponse(data: UsersPage): UsersPageResponse {
  return {
    users: data.users.map((u) => toMeResponse(u)),
    limit: data.limit,
    page: data.page,
    total: data.total,
  };
}
