import type { DayOfWeek } from '../types/workspace-availability.types';

export function todayInTimezone(tz: string): string {
  return Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function nowInTimezone(tz: string) {
  const now = new Date();
  const todayDate = Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const nowTime = Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);

  return { todayDate, nowTime };
}

export function getDateInTimezone(timezone: string): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return new Date(
    Date.UTC(
      Number(values.year!),
      Number(values.month!) - 1,
      Number(values.day!),
      Number(values.hour!),
      Number(values.minute!),
      Number(values.second!),
    ),
  );
}

export function dayOfWeekOf(date: string): DayOfWeek {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const days: DayOfWeek[] = ['7', '1', '2', '3', '4', '5', '6'];
  return days[day]!;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours! * 60 + minutes!;
}
