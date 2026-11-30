import type { OpeningHour } from '../../types/public-room.types';

export const getEffectiveHours = (roomHours: OpeningHour[], workspaceHours: OpeningHour[]) =>
  [...(roomHours.length > 0 ? roomHours : workspaceHours)].sort((a, b) =>
    a.dayOfWeek.localeCompare(b.dayOfWeek),
  );
