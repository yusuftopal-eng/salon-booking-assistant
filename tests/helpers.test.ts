import { describe, expect, it } from "vitest";
import { buildCalendar, escapeIcsText } from "@/lib/ics";
import { displayPhone, maskPersonalData, normalizeTrPhone } from "@/lib/privacy";
import { quotaState, readLimits } from "@/lib/quota";
import { addDays, isDateString, weekdayOf, zonedInstant } from "@/lib/time";

describe("privacy", () => {
  it("masks phone numbers, e-mails and national ids", () => {
    const out = maskPersonalData("Numaram 0532 123 45 67, mail ali@ornek.com, TC 12345678901");
    expect(out).not.toMatch(/0532|ali@|12345678901/);
    expect(out).toContain("[telefon]");
    expect(out).toContain("[e-posta]");
  });

  it("keeps ordinary text intact", () => {
    expect(maskPersonalData("Yarın 15:00 lazer var mı?")).toBe("Yarın 15:00 lazer var mı?");
  });

  it.each([
    ["0532 123 45 67", "+905321234567"],
    ["+90 532 123 4567", "+905321234567"],
    ["5321234567", "+905321234567"],
    ["0212 123 45 67", null],
    ["123", null],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeTrPhone(input)).toBe(expected);
  });

  it("formats phones for display", () => {
    expect(displayPhone("+905321234567")).toBe("0532 123 45 67");
  });
});

describe("ics", () => {
  it("escapes special characters", () => {
    expect(escapeIcsText("a,b;c\nd\\")).toBe("a\\,b\;c\\nd\\\\");
  });

  it("builds a valid calendar with CRLF line endings", () => {
    const ics = buildCalendar(
      "Salon",
      [{ uid: "1@x", start: new Date("2026-12-02T07:00:00Z"), end: new Date("2026-12-02T08:00:00Z"), summary: "Kaş, Ayşe" }],
      new Date("2026-12-01T00:00:00Z"),
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261202T070000Z");
    expect(ics).toContain("SUMMARY:Kaş\\, Ayşe");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });

  it("folds long lines to 75 octets", () => {
    const ics = buildCalendar("S", [{ uid: "1", start: new Date(0), end: new Date(0), summary: "ç".repeat(80) }]);
    for (const line of ics.split("\r\n")) expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
  });
});

describe("quota", () => {
  const limits = { soft: 100, hard: 150 };
  it.each([
    [0, "ok"],
    [79, "ok"],
    [80, "warning"],
    [100, "exceeded"],
    [150, "blocked"],
  ] as const)("%i replies → %s", (used, state) => {
    expect(quotaState(used, limits)).toBe(state);
  });

  it("falls back to sane defaults", () => {
    expect(readLimits({})).toEqual({ soft: 5000, hard: 7500 });
    expect(readLimits({ AI_MONTHLY_SOFT_LIMIT: "100", AI_MONTHLY_HARD_LIMIT: "50" }).hard).toBeGreaterThan(100);
  });
});

describe("time", () => {
  it("validates calendar dates", () => {
    expect(isDateString("2026-02-28")).toBe(true);
    expect(isDateString("2026-02-30")).toBe(false);
    expect(isDateString("26-1-1")).toBe(false);
  });

  it("converts Istanbul wall time to UTC (UTC+3)", () => {
    expect(zonedInstant("2026-12-02", "10:00", "Europe/Istanbul").toISOString()).toBe("2026-12-02T07:00:00.000Z");
  });

  it("computes weekdays and adds days across month ends", () => {
    expect(weekdayOf("2026-12-02", "Europe/Istanbul")).toBe(3);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
