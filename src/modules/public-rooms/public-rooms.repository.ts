import { and, or, type ModelAccessor } from '@prisma/orm-postgres/orm-client';
import { db } from '../../prisma/db';
import type { DbClient } from '../../types/common';
import type {
  ListPublicRoomsFilters,
  ListPublicRoomsQuery,
  PublicRoomListItem,
  PublicRoomRow,
} from '../../types/public-room.types';
import type { Contract } from '../../prisma/contract';
import { escapeLike } from '../../utils/escape-like';
import { dayOfWeekOf } from '../../utils/date';

type RoomModel = ModelAccessor<Contract, 'Room', 'public'>;
function orderedBy(sort: ListPublicRoomsQuery['sort']) {
  switch (sort) {
    case 'price_asc':
      return [(room: RoomModel) => room.pricePerHour.asc(), (room: RoomModel) => room.id.desc()];
    case 'price_desc':
      return [(room: RoomModel) => room.pricePerHour.desc(), (room: RoomModel) => room.id.desc()];
    case 'newest':
    default:
      return [(room: RoomModel) => room.createdAt.desc(), (room: RoomModel) => room.id.desc()];
  }
}

const roomsFilter = (filters: ListPublicRoomsFilters) =>
  db.orm.public.Room.fragment((rooms) => {
    let query = rooms.where((r) => r.workspace.some({ status: 'active' }));

    const { search, capacity, features, country, date, start_at: startAt } = filters;

    if (capacity !== undefined) query = query.where((r) => r.capacity.gte(capacity));

    if (search !== undefined) {
      const pattern = `%${escapeLike(search)}%`;
      query = query.where((r) =>
        or(
          r.name.ilike(pattern),
          r.code.ilike(pattern),
          r.description.ilike(pattern),
          r.workspace.some((w) => or(w.name.ilike(pattern), w.description.ilike(pattern))),
        ),
      );
    }

    if (country !== undefined) {
      query = query.where((r) =>
        r.workspace.some((w) => w.location.some((l) => l.country.some({ iso2Code: country }))),
      );
    }

    if (features !== undefined) {
      for (const slug of features) {
        query = query.where((r) => r.roomFeatures.some((rf) => rf.feature.some({ slug })));
      }
    }

    if (date !== undefined && startAt !== undefined) {
      const dayOfWeek = dayOfWeekOf(date);
      const endAt = `${Number(startAt.slice(0, 2)) + 1}`.padStart(2, '0').padEnd(5, ':00');

      query = query.where((r) =>
        r.bookings.none((b) =>
          and(
            b.date.eq(date),
            b.startAt.eq(startAt),
            b.status.neq('cancelled'),
            or(b.status.eq('confirmed'), b.expiresAt.gt(new Date())),
          ),
        ),
      );

      query = query.where((r) =>
        or(
          r.availabilities.some((a) =>
            and(a.dayOfWeek.eq(dayOfWeek), a.startAt.lte(startAt), a.endAt.gte(endAt)),
          ),
          and(
            r.availabilities.none(),
            r.workspace.some((w) =>
              w.availabilities.some((a) =>
                and(a.dayOfWeek.eq(dayOfWeek), a.startAt.lte(startAt), a.endAt.gte(endAt)),
              ),
            ),
          ),
        ),
      );

      query = query.where((r) =>
        r.unavailabilities.none((u) =>
          and(u.dayDate.eq(date), u.startAt.lt(endAt), u.endAt.gt(startAt)),
        ),
      );
    }

    return query;
  });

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

  async findPage(
    filters: ListPublicRoomsFilters,
    sort: ListPublicRoomsQuery['sort'],
    page: number,
    limit: number,
    client: DbClient = db,
  ) {
    const items = await client.orm.public.Room.with(roomsFilter(filters))
      .include('workspace', (w) => w.include('location', (l) => l.include('country')))
      .orderBy(orderedBy(sort))
      .limit(limit)
      .offset((page - 1) * limit)
      .all()
      .toArray();

    return items as PublicRoomListItem[];
  },

  async count(filters: ListPublicRoomsFilters, client: DbClient = db): Promise<number> {
    const result = await client.orm.public.Room.with(roomsFilter(filters)).aggregate((agg) => ({
      total: agg.count(),
    }));
    return result.total;
  },
};
