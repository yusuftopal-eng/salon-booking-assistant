import type { WeeklyHours } from "@/db/schema";
import { minutesToMs, weekdayOf, zonedInstant } from "./time";

export interface ServiceSpec {
  id: string;
  durationMin: number;
  bufferMin: number;
  resourceId: string | null;
}

export interface StaffSpec {
  id: string;
  weeklyHours: WeeklyHours;
  serviceIds: string[];
}

export interface ResourceSpec {
  id: string;
  capacity: number;
}

/** An existing booking that blocks time. `busyUntil` includes the buffer. */
export interface BusyBlock {
  staffId: string;
  startsAt: Date;
  busyUntil: Date;
  resourceId: string | null;
}

export interface AvailabilityInput {
  date: string; // YYYY-MM-DD in the salon's time zone
  timezone: string;
  openingHours: WeeklyHours;
  slotStepMin: number;
  leadTimeMin: number;
  now: Date;
  service: ServiceSpec;
  staff: StaffSpec[];
  resources: ResourceSpec[];
  busy: BusyBlock[];
}

export interface Slot {
  startsAt: Date;
  endsAt: Date;
  staffIds: string[];
}

interface Interval {
  start: number;
  end: number;
}

function rangesForDay(hours: WeeklyHours, weekday: number, date: string, tz: string): Interval[] {
  const ranges = hours[String(weekday)] ?? [];
  return ranges.map(([from, to]) => ({
    start: zonedInstant(date, from, tz).getTime(),
    end: zonedInstant(date, to, tz).getTime(),
  }));
}

function contains(ranges: Interval[], start: number, end: number): boolean {
  return ranges.some((r) => start >= r.start && end <= r.end);
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Lists bookable start times for one service on one day.
 *
 * A start time is offered when at least one staff member who performs the service:
 *  - works for the whole service + buffer window,
 *  - is free during that window,
 * the salon is open for the whole window, the start respects the lead time,
 * and the service's resource (e.g. a laser device) still has capacity.
 */
export function findAvailableSlots(input: AvailabilityInput): Slot[] {
  const { date, timezone: tz, service } = input;
  const weekday = weekdayOf(date, tz);
  const salonRanges = rangesForDay(input.openingHours, weekday, date, tz);
  if (salonRanges.length === 0) return [];

  const capable = input.staff.filter((s) => s.serviceIds.includes(service.id));
  if (capable.length === 0) return [];

  const staffRanges = new Map(capable.map((s) => [s.id, rangesForDay(s.weeklyHours, weekday, date, tz)]));
  const resource = service.resourceId ? input.resources.find((r) => r.id === service.resourceId) : undefined;
  const durationMs = minutesToMs(service.durationMin);
  const blockMs = minutesToMs(service.durationMin + service.bufferMin);
  const stepMs = minutesToMs(input.slotStepMin);
  const earliest = input.now.getTime() + minutesToMs(input.leadTimeMin);

  const dayStart = Math.min(...salonRanges.map((r) => r.start));
  const dayEnd = Math.max(...salonRanges.map((r) => r.end));
  const slots: Slot[] = [];

  for (let start = dayStart; start + durationMs <= dayEnd; start += stepMs) {
    if (start < earliest) continue;
    const end = start + blockMs;
    // The service itself must finish while the salon is open; the buffer may run over closing time.
    if (!contains(salonRanges, start, start + durationMs)) continue;

    if (resource) {
      const inUse = input.busy.filter(
        (b) => b.resourceId === resource.id && overlaps(start, end, b.startsAt.getTime(), b.busyUntil.getTime()),
      ).length;
      if (inUse >= resource.capacity) continue;
    }

    const freeStaff = capable
      .filter((s) => contains(staffRanges.get(s.id) ?? [], start, start + durationMs))
      .filter(
        (s) =>
          !input.busy.some(
            (b) => b.staffId === s.id && overlaps(start, end, b.startsAt.getTime(), b.busyUntil.getTime()),
          ),
      )
      .map((s) => s.id);

    if (freeStaff.length > 0) {
      slots.push({ startsAt: new Date(start), endsAt: new Date(start + durationMs), staffIds: freeStaff });
    }
  }

  return slots;
}
