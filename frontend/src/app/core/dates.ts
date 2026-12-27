/**
 * Calendar days as YYYY-MM-DD strings.
 *
 * `new Date('2026-12-21')` is midnight UTC, which is still the 20th in Colorado. Always go
 * through these helpers, which stay on the athlete's own calendar.
 */
import { IsoDate } from './models';

export function toDate(iso: IsoDate): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function toIso(date: Date): IsoDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function today(): IsoDate {
  return toIso(new Date());
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  const date = toDate(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  // Rounding absorbs the 23 and 25 hour days when the clocks change.
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
}

export function mondayOf(iso: IsoDate): IsoDate {
  return addDays(iso, -((toDate(iso).getDay() + 6) % 7));
}

export function formatDay(iso: IsoDate, options: Intl.DateTimeFormatOptions = {}): string {
  const style = Object.keys(options).length
    ? options
    : ({ month: 'short', day: 'numeric' } as const);
  return new Intl.DateTimeFormat('en-US', style).format(toDate(iso));
}
