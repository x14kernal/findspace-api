import { BadRequestError } from '../../errors/bad-request.error';
import { ConflictError } from '../../errors/conflict.error';
import { ForbiddenError } from '../../errors/forbidden.error';
import { NotFoundError } from '../../errors/not-found.error';
import { ERROR_CODES } from '../../i18n';
import { storage } from '../../integrations/storage/storage.client';
import type { AuthUser, NewUser, User, UsersPage, UserWithProfile } from '../../types/user.types';
import { bookingsService } from '../bookings/bookings.service';
import { workspacesService } from '../workspaces/workspaces.service';
import { usersRepository } from './users.repository';

export const usersService = {
  async isEmailExist(email: string): Promise<boolean> {
    const user = await usersRepository.findByEmail(email);
    return user !== null;
  },

  findByEmail(email: string): Promise<User | null> {
    return usersRepository.findByEmail(email);
  },

  findByGoogleId(googleId: string): Promise<User | null> {
    return usersRepository.findByGoogleId(googleId);
  },

  findById(id: string): Promise<User | null> {
    return usersRepository.findById(id);
  },

  create(data: NewUser): Promise<User> {
    return usersRepository.create(data);
  },

  async getMeOrThrow(id: string): Promise<UserWithProfile> {
    const user = await usersRepository.findByIdWithProfile(id);
    if (!user) {
      throw new NotFoundError('User not found.', ERROR_CODES.USER_NOT_FOUND);
    }
    return user;
  },

  async getAllForAdmin(page: number, limit: number): Promise<UsersPage> {
    const [users, total] = await Promise.all([
      usersRepository.findUsersForAdmin(page, limit),
      usersRepository.countUsersForAdmin(),
    ]);

    return { users, page, total, limit };
  },

  async getOneForAdmin(id: string): Promise<UserWithProfile> {
    const user = await usersRepository.findByIdWithProfile(id);
    if (!user) {
      throw new NotFoundError('User not found.', ERROR_CODES.USER_NOT_FOUND);
    }
    return user;
  },

  async deleteOneForAdmin(id: string, admin: AuthUser): Promise<void> {
    if (id === admin.id) {
      throw new BadRequestError(
        'You can not delete your own account.',
        ERROR_CODES.USER_CANNOT_DELETE_SELF,
      );
    }

    const user = await usersRepository.findByIdWithProfile(id);
    if (!user) {
      throw new NotFoundError('User not found.', ERROR_CODES.USER_NOT_FOUND);
    }

    if (user.role === 'admin') {
      throw new ForbiddenError(
        'You can not delete an admin.',
        ERROR_CODES.USER_CANNOT_DELETE_ADMIN,
      );
    }

    if (await workspacesService.hasWorkspaceForUser(user.id)) {
      throw new ConflictError(
        'Can not delete this user because the user owns a workspace.',
        ERROR_CODES.USER_OWNS_WORKSPACE,
      );
    }

    if (await bookingsService.hasAnyForUser(user.id)) {
      throw new ConflictError(
        'Can not delete this user because the user has bookings.',
        ERROR_CODES.USER_HAS_BOOKINGS,
      );
    }

    const avatarUrl = user.profile?.avatarUrl;

    const deleted = await usersRepository.remove(user.id);
    if (!deleted) {
      throw new NotFoundError('User not found.', ERROR_CODES.USER_NOT_FOUND);
    }

    if (avatarUrl) {
      try {
        await storage.remove(storage.getKeyFromUrl(avatarUrl)!);
      } catch (error) {
        console.log(error);
      }
    }
  },

  async deleteMe(id: string): Promise<void> {
    const user = await usersRepository.findByIdWithProfile(id);
    if (!user) {
      throw new NotFoundError('User not found.', ERROR_CODES.USER_NOT_FOUND);
    }

    if (user.role === 'admin') {
      throw new ForbiddenError(
        'You can not delete an admin.',
        ERROR_CODES.USER_CANNOT_DELETE_ADMIN,
      );
    }

    if (await workspacesService.hasWorkspaceForUser(user.id)) {
      throw new ConflictError(
        'Can not delete this user because the user owns a workspace.',
        ERROR_CODES.USER_OWNS_WORKSPACE,
      );
    }

    if (await bookingsService.hasAnyForUser(user.id)) {
      throw new ConflictError(
        'Can not delete this user because the user has bookings.',
        ERROR_CODES.USER_HAS_BOOKINGS,
      );
    }

    const avatarUrl = user.profile?.avatarUrl;

    const deleted = await usersRepository.remove(user.id);
    if (!deleted) {
      throw new NotFoundError('User not found.', ERROR_CODES.USER_NOT_FOUND);
    }

    if (avatarUrl) {
      try {
        await storage.remove(storage.getKeyFromUrl(avatarUrl)!);
      } catch (error) {
        console.log(error);
      }
    }
  },
};
