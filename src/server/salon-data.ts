import { and, eq, gte, inArray, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { appointments, resources, salons, services, staff, staffServices } from "@/db/schema";
import type { BusyBlock, ResourceSpec, StaffSpec } from "@/lib/availability";

export async function getSalonBySlug(slug: string) {
  return db.query.salons.findFirst({ where: eq(salons.slug, slug) });
}

export async function getActiveServices(salonId: string) {
  return db.query.services.findMany({
    where: and(eq(services.salonId, salonId), eq(services.isActive, true)),
    orderBy: (s, { asc }) => [asc(s.name)],
  });
}

export async function getStaffSpecs(salonId: string): Promise<(StaffSpec & { name: string })[]> {
  const rows = await db.query.staff.findMany({
    where: and(eq(staff.salonId, salonId), eq(staff.isActive, true)),
    with: { staffServices: true },
  });
  return rows.map((s) => ({
    id: s.id,
    name: s.name,
    weeklyHours: s.weeklyHours,
    serviceIds: s.staffServices.map((x) => x.serviceId),
  }));
}

export async function getResourceSpecs(salonId: string): Promise<ResourceSpec[]> {
  const rows = await db.select().from(resources).where(eq(resources.salonId, salonId));
  return rows.map((r) => ({ id: r.id, capacity: r.capacity }));
}

/** Non-cancelled appointments overlapping [from, to), with the resource of their service. */
export async function getBusyBlocks(
  salonId: string,
  from: Date,
  to: Date,
  executor: Pick<typeof db, "select"> = db,
): Promise<BusyBlock[]> {
  const rows = await executor
    .select({
      staffId: appointments.staffId,
      startsAt: appointments.startsAt,
      busyUntil: appointments.busyUntil,
      resourceId: services.resourceId,
    })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(
      and(
        eq(appointments.salonId, salonId),
        ne(appointments.status, "cancelled"),
        lt(appointments.startsAt, to),
        gte(appointments.busyUntil, from),
      ),
    );
  return rows;
}

export async function getServiceNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await db.select({ id: services.id, name: services.name }).from(services).where(inArray(services.id, ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}

export async function getStaffServiceLinks(salonId: string) {
  return db
    .select({ staffId: staffServices.staffId, serviceId: staffServices.serviceId })
    .from(staffServices)
    .innerJoin(staff, eq(staff.id, staffServices.staffId))
    .where(eq(staff.salonId, salonId));
}
