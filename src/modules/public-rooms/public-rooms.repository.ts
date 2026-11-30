import { db } from '../../prisma/db';
import type { DbClient } from '../../types/common';
import type { PublicRoomListItem, PublicRoomRow } from '../../types/public-room.types';

export const publicRoomsRepository = {
  async findOne(id: string, client: DbClient = db) {
    const room = await client.orm.public.Room.where({ id })
      .where((r) => r.workspace.some({ status: 'active' }))
      .include('workspace', (w) =>
        w.include('location', (l) => l.include('country')).include('availabilities'),
      )
      .include('roomFeatures', (rf) => rf.include('feature'))
      .include('availabilities')
      .first();
    return room as PublicRoomRow | null;
  },

  async findPage(page: number, limit: number, client: DbClient = db) {
    const items = await client.orm.public.Room.where((r) => r.workspace.some({ status: 'active' }))
      .include('workspace', (w) => w.include('location', (l) => l.include('country')))
      .orderBy([(r) => r.createdAt.desc(), (r) => r.id.desc()])
      .limit(limit)
      .offset((page - 1) * limit)
      .all()
      .toArray();

    return items as PublicRoomListItem[];
  },

  async count(client: DbClient = db): Promise<number> {
    const result = await client.orm.public.Room.where((r) =>
      r.workspace.some({ status: 'active' }),
    ).aggregate((agg) => ({ total: agg.count() }));
    return result.total;
  },
};
