import { describe, expect, it } from "vitest";
import { findAvailableSlots, type AvailabilityInput } from "@/lib/availability";
import { formatInZone, zonedInstant } from "@/lib/time";

const TZ = "Europe/Istanbul";
const DATE = "2026-12-02"; // Wednesday
const allWeek = (r: [string, string][]) => ({ "0": r, "1": r, "2": r, "3": r, "4": r, "5": r, "6": r });

function base(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    date: DATE,
    timezone: TZ,
    openingHours: allWeek([["09:00", "12:00"]]),
    slotStepMin: 30,
    leadTimeMin: 0,
    now: zonedInstant("2026-12-01", "08:00", TZ),
    service: { id: "s1", durationMin: 60, bufferMin: 0, resourceId: null },
    staff: [{ id: "a", weeklyHours: allWeek([["09:00", "12:00"]]), serviceIds: ["s1"] }],
    resources: [],
    busy: [],
    ...overrides,
  };
}

const times = (input: AvailabilityInput) => findAvailableSlots(input).map((s) => formatInZone(s.startsAt, TZ, "HH:mm"));

describe("findAvailableSlots", () => {
  it("offers every step where the service fits before closing", () => {
    expect(times(base())).toEqual(["09:00", "09:30", "10:00", "10:30", "11:00"]);
  });

  it("returns nothing on a closed day", () => {
    expect(times(base({ openingHours: { "3": [] } }))).toEqual([]);
  });

  it("skips times blocked by an existing booking including its buffer", () => {
    const busy = [
      {
        staffId: "a",
        startsAt: zonedInstant(DATE, "10:00", TZ),
        busyUntil: zonedInstant(DATE, "11:00", TZ),
        resourceId: null,
      },
    ];
    expect(times(base({ busy }))).toEqual(["09:00", "11:00"]);
  });

  it("uses the service buffer when checking the next appointment", () => {
    const busy = [{ staffId: "a", startsAt: zonedInstant(DATE, "11:00", TZ), busyUntil: zonedInstant(DATE, "12:00", TZ), resourceId: null }];
    const service = { id: "s1", durationMin: 60, bufferMin: 15, resourceId: null };
    // 10:00 would end at 11:00 but its buffer runs to 11:15, overlapping the 11:00 booking.
    expect(times(base({ busy, service }))).toEqual(["09:00", "09:30"]);
  });

  it("lets a second staff member take a slot the first is busy in", () => {
    const staff = [
      { id: "a", weeklyHours: allWeek([["09:00", "12:00"]]), serviceIds: ["s1"] },
      { id: "b", weeklyHours: allWeek([["09:00", "12:00"]]), serviceIds: ["s1"] },
    ];
    const busy = [{ staffId: "a", startsAt: zonedInstant(DATE, "09:00", TZ), busyUntil: zonedInstant(DATE, "12:00", TZ), resourceId: null }];
    const slots = findAvailableSlots(base({ staff, busy }));
    expect(slots).toHaveLength(5);
    expect(slots.every((s) => s.staffIds.length === 1 && s.staffIds[0] === "b")).toBe(true);
  });

  it("respects resource capacity across staff", () => {
    const staff = [
      { id: "a", weeklyHours: allWeek([["09:00", "12:00"]]), serviceIds: ["s1"] },
      { id: "b", weeklyHours: allWeek([["09:00", "12:00"]]), serviceIds: ["s1"] },
    ];
    const service = { id: "s1", durationMin: 60, bufferMin: 0, resourceId: "laser" };
    const busy = [{ staffId: "a", startsAt: zonedInstant(DATE, "09:00", TZ), busyUntil: zonedInstant(DATE, "10:00", TZ), resourceId: "laser" }];
    const result = times(base({ staff, service, busy, resources: [{ id: "laser", capacity: 1 }] }));
    expect(result).toEqual(["10:00", "10:30", "11:00"]);
  });

  it("only offers staff who perform the service and work at that time", () => {
    const staff = [
      { id: "a", weeklyHours: allWeek([["09:00", "10:00"]]), serviceIds: ["s1"] },
      { id: "b", weeklyHours: allWeek([["09:00", "12:00"]]), serviceIds: ["other"] },
    ];
    expect(times(base({ staff }))).toEqual(["09:00"]);
  });

  it("applies the lead time relative to now", () => {
    const now = zonedInstant(DATE, "09:10", TZ);
    expect(times(base({ now, leadTimeMin: 60 }))).toEqual(["10:30", "11:00"]);
  });

  it("supports split opening hours", () => {
    const openingHours = allWeek([
      ["09:00", "10:00"],
      ["11:00", "12:00"],
    ]);
    expect(times(base({ openingHours }))).toEqual(["09:00", "11:00"]);
  });
});
