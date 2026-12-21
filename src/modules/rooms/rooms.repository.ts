import type { Numeric, Varchar } from '@prisma/orm-postgres/target/codec-types';
import { db } from '../../prisma/db';
import type { DbClient } from '../../types/common';
import type { NewRoomRow, Room, UpdateRoomRow } from '../../types/room.types';

export const roomsRepository = {
  findAllByWorkspaceId(workspaceId: string, client: DbClient = db): Promise<Room[]> {
    return client.orm.public.Room.where({ workspaceId })
      .orderBy((r) => r.code.asc())
      .all()
      .toArray();
  },

  findById(id: string, client: DbClient = db): Promise<Room | null> {
    return client.orm.public.Room.where({ id }).first();
  },

  findByIdAndWorkspaceId(
    roomId: string,
    workspaceId: string,
    client: DbClient = db,
  ): Promise<Room | null> {
    return client.orm.public.Room.where({ workspaceId, id: roomId }).first();
  },

  findByCodeAndWorkspaceId(
    code: string,
    workspaceId: string,
    client: DbClient = db,
  ): Promise<Room | null> {
    return client.orm.public.Room.where({ workspaceId, code: code as Varchar<25> }).first();
  },

  async findHighestFloorNumberByWorkspaceId(
    workspaceId: string,
    client: DbClient,
  ): Promise<number | null> {
    const room = await client.orm.public.Room.where({ workspaceId })
      .orderBy((r) => r.floorNumber.desc())
      .first();
    return room?.floorNumber ?? null;
  },

  create(data: NewRoomRow, client: DbClient = db): Promise<Room> {
    return client.orm.public.Room.create({
      ...data,
      code: data.code as Varchar<25>,
      lengthM: data.lengthM as Numeric<4, 2>,
      widthM: data.widthM as Numeric<4, 2>,
      pricePerHour: data.pricePerHour as Numeric<12, 2>,
    });
  },

  update(
    roomId: string,
    workspaceId: string,
    data: UpdateRoomRow,
    client: DbClient = db,
  ): Promise<Room | null> {
    const { code, lengthM, widthM, pricePerHour, ...rest } = data;
    return client.orm.public.Room.where({ id: roomId, workspaceId }).update({
      ...rest,
      ...(code !== undefined && { code: code as Varchar<25> }),
      ...(lengthM !== undefined && { lengthM: lengthM as Numeric<4, 2> }),
      ...(widthM !== undefined && { widthM: widthM as Numeric<4, 2> }),
      ...(pricePerHour !== undefined && { pricePerHour: pricePerHour as Numeric<12, 2> }),
    });
  },
  remove(id: string, workspaceId: string, client: DbClient = db): Promise<Room | null> {
    return client.orm.public.Room.where({ id, workspaceId }).delete();
  },

  async findRoomsForAdmin(page: number, limit: number, client: DbClient = db): Promise<Room[]> {
    const items = await client.orm.public.Room.orderBy([
      (b) => b.createdAt.desc(),
      (b) => b.id.desc(),
    ])
      .limit(limit)
      .offset((page - 1) * limit)
      .all()
      .toArray();

    return items;
  },

  async countRoomsForAdmin(client: DbClient = db) {
    const result = await client.orm.public.Room.aggregate((agg) => ({ total: agg.count() }));
    return result.total;
  },
};
