import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

export function isTimeString(value: string): boolean {
  return TIME_RE.test(value);
}

/** Converts a wall-clock date + time in `tz` to an absolute instant. */
export function zonedInstant(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, hh, mm, 0, tz).getTime());
}

/** Day of week (0 = Sunday) of a calendar date in the given time zone. */
export function weekdayOf(date: string, tz: string): number {
  return new TZDate(zonedInstant(date, "12:00", tz).getTime(), tz).getDay();
}

export function formatInZone(instant: Date, tz: string, pattern: string): string {
  return format(new TZDate(instant.getTime(), tz), pattern);
}

/** Calendar date ("YYYY-MM-DD") of an instant in the given time zone. */
export function toDateString(instant: Date, tz: string): string {
  return formatInZone(instant, tz, "yyyy-MM-dd");
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

export function minutesToMs(min: number): number {
  return min * 60_000;
}
