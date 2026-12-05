import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appointments, customers, salons, services } from "@/db/schema";
import { findAvailableSlots, type Slot } from "@/lib/availability";
import { addDays, minutesToMs, toDateString, zonedInstant } from "@/lib/time";
import { getBusyBlocks, getResourceSpecs, getStaffSpecs } from "./salon-data";

type Salon = typeof salons.$inferSelect;
type Service = typeof services.$inferSelect;

export class BookingError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "unavailable" | "outside_window" | "inactive",
  ) {
    super(message);
  }
}

function dayBounds(date: string, tz: string) {
  return { from: zonedInstant(date, "00:00", tz), to: zonedInstant(addDays(date, 1), "00:00", tz) };
}

export function isWithinBookingWindow(salon: Salon, date: string, now = new Date()): boolean {
  const today = toDateString(now, salon.timezone);
  return date >= today && date <= addDays(today, salon.bookingWindowDays);
}

export async function computeSlots(salon: Salon, service: Service, date: string, now = new Date()): Promise<Slot[]> {
  if (!isWithinBookingWindow(salon, date, now)) return [];
  const { from, to } = dayBounds(date, salon.timezone);
  const [staffSpecs, resourceSpecs, busy] = await Promise.all([
    getStaffSpecs(salon.id),
    getResourceSpecs(salon.id),
    getBusyBlocks(salon.id, from, to),
  ]);
  return findAvailableSlots({
    date,
    timezone: salon.timezone,
    openingHours: salon.openingHours,
    slotStepMin: salon.slotStepMin,
    leadTimeMin: salon.leadTimeMin,
    now,
    service,
    staff: staffSpecs,
    resources: resourceSpecs,
    busy,
  });
}

export interface CreateAppointmentInput {
  salon: Salon;
  serviceId: string;
  startsAt: Date;
  staffId?: string;
  name: string;
  phone: string; // already normalised
  note?: string;
  source: "web" | "chat" | "phone" | "instagram" | "whatsapp";
  /** Panel entries skip lead-time and window rules but never double-book. */
  bypassPublicRules?: boolean;
  now?: Date;
}

/**
 * Creates an appointment inside a transaction guarded by a per-salon advisory lock,
 * re-running the availability check so two people can never book the same slot.
 */
export async function createAppointment(input: CreateAppointmentInput) {
  const { salon } = input;
  const now = input.now ?? new Date();
  if (!salon.isActive) throw new BookingError("Bu salon şu an randevu almıyor.", "inactive");

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${salon.id}))`);

    const service = await tx.query.services.findFirst({
      where: and(eq(services.id, input.serviceId), eq(services.salonId, salon.id), eq(services.isActive, true)),
    });
    if (!service) throw new BookingError("Hizmet bulunamadı.", "not_found");

    const date = toDateString(input.startsAt, salon.timezone);
    if (!input.bypassPublicRules && !isWithinBookingWindow(salon, date, now)) {
      throw new BookingError("Bu tarih için randevu alınamıyor.", "outside_window");
    }

    const { from, to } = dayBounds(date, salon.timezone);
    const [staffSpecs, resourceSpecs, busy] = await Promise.all([
      getStaffSpecs(salon.id),
      getResourceSpecs(salon.id),
      getBusyBlocks(salon.id, from, to, tx),
    ]);
    const slots = findAvailableSlots({
      date,
      timezone: salon.timezone,
      openingHours: salon.openingHours,
      slotStepMin: input.bypassPublicRules ? 5 : salon.slotStepMin,
      leadTimeMin: input.bypassPublicRules ? -24 * 60 : salon.leadTimeMin,
      now,
      service,
      staff: staffSpecs,
      resources: resourceSpecs,
      busy,
    });
    const slot = slots.find((s) => s.startsAt.getTime() === input.startsAt.getTime());
    const staffId = slot && (input.staffId ? slot.staffIds.find((id) => id === input.staffId) : slot.staffIds[0]);
    if (!slot || !staffId) throw new BookingError("Seçilen saat artık müsait değil.", "unavailable");

    const [customer] = await tx
      .insert(customers)
      .values({ salonId: salon.id, name: input.name, phone: input.phone })
      .onConflictDoUpdate({ target: [customers.salonId, customers.phone], set: { name: input.name } })
      .returning();

    const endsAt = new Date(input.startsAt.getTime() + minutesToMs(service.durationMin));
    const busyUntil = new Date(endsAt.getTime() + minutesToMs(service.bufferMin));
    const status = input.source === "phone" || salon.autoConfirm ? "confirmed" : "requested";

    const [created] = await tx
      .insert(appointments)
      .values({
        salonId: salon.id,
        customerId: customer.id,
        serviceId: service.id,
        staffId,
        startsAt: input.startsAt,
        endsAt,
        busyUntil,
        status,
        source: input.source,
        note: input.note ?? "",
      })
      .returning();

    return { appointment: created, service };
  });
}
