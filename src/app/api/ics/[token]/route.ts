import { and, eq, gte, ne } from "drizzle-orm";
import { db } from "@/db";
import { appointments, salons } from "@/db/schema";
import { buildCalendar } from "@/lib/ics";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: RouteContext<"/api/ics/[token]">) {
  const { token } = await ctx.params;
  const salon = await db.query.salons.findFirst({ where: eq(salons.icsToken, token.replace(/\.ics$/, "")) });
  if (!salon) return new Response("Not found", { status: 404 });

  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const rows = await db.query.appointments.findMany({
    where: and(eq(appointments.salonId, salon.id), ne(appointments.status, "cancelled"), gte(appointments.startsAt, since)),
    with: { service: true, staff: true, customer: true },
    orderBy: (a, { asc }) => [asc(a.startsAt)],
  });

  const body = buildCalendar(
    salon.name,
    rows.map((a) => ({
      uid: `${a.id}@salon-booking-assistant`,
      start: a.startsAt,
      end: a.endsAt,
      summary: `${a.service.name} – ${a.customer.name}`,
      description: `Personel: ${a.staff.name}${a.status === "requested" ? " (onay bekliyor)" : ""}`,
      status: a.status === "requested" ? "TENTATIVE" : "CONFIRMED",
    })),
  );
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${salon.slug}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
