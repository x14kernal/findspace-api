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

export function dayOfWeekOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (day === 0) return '7';
  return `${day}`;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours! * 60 + minutes!;
}
