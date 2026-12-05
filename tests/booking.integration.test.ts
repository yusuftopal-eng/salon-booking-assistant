import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("createAppointment (PostgreSQL)", async () => {
  const { db, pool } = await import("@/db");
  const schema = await import("@/db/schema");
  const { createAppointment, BookingError } = await import("@/server/booking");
  const { zonedInstant, addDays, toDateString } = await import("@/lib/time");

  const slug = `test-${randomBytes(4).toString("hex")}`;
  let salon: typeof schema.salons.$inferSelect;
  let serviceId: string;
  const hours = { "0": [["09:00", "18:00"]], "1": [["09:00", "18:00"]], "2": [["09:00", "18:00"]], "3": [["09:00", "18:00"]], "4": [["09:00", "18:00"]], "5": [["09:00", "18:00"]], "6": [["09:00", "18:00"]] } as Record<string, [string, string][]>;
  const date = addDays(toDateString(new Date(), "Europe/Istanbul"), 3);

  beforeAll(async () => {
    [salon] = await db
      .insert(schema.salons)
      .values({ slug, name: "Test", openingHours: hours, passwordHash: "x", icsToken: randomBytes(8).toString("hex") })
      .returning();
    const [service] = await db
      .insert(schema.services)
      .values({ salonId: salon.id, name: "Kaş", durationMin: 30, bufferMin: 0, priceTry: 100 })
      .returning();
    serviceId = service.id;
    const [member] = await db.insert(schema.staff).values({ salonId: salon.id, name: "A", weeklyHours: hours }).returning();
    await db.insert(schema.staffServices).values({ staffId: member.id, serviceId });
  });

  afterAll(async () => {
    await db.delete(schema.salons).where(eq(schema.salons.id, salon.id));
    await pool.end();
  });

  it("books a free slot", async () => {
    const { appointment } = await createAppointment({
      salon,
      serviceId,
      startsAt: zonedInstant(date, "10:00", salon.timezone),
      name: "Ayşe",
      phone: "+905321111111",
      source: "web",
    });
    expect(appointment.status).toBe("requested");
  });

  it("never double-books under concurrent requests", async () => {
    const attempts = Array.from({ length: 5 }, (_, i) =>
      createAppointment({
        salon,
        serviceId,
        startsAt: zonedInstant(date, "14:00", salon.timezone),
        name: `Kişi ${i}`,
        phone: `+90532222222${i}`,
        source: "web",
      }),
    );
    const results = await Promise.allSettled(attempts);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected.every((r) => r.reason instanceof BookingError)).toBe(true);
  });

  it("rejects times outside opening hours", async () => {
    await expect(
      createAppointment({
        salon,
        serviceId,
        startsAt: zonedInstant(date, "20:00", salon.timezone),
        name: "Ali",
        phone: "+905323333333",
        source: "web",
      }),
    ).rejects.toBeInstanceOf(BookingError);
  });
});
