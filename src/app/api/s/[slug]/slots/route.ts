import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { services } from "@/db/schema";
import { computeSlots } from "@/server/booking";
import { jsonError } from "@/server/http";
import { getSalonBySlug } from "@/server/salon-data";
import { formatInZone, isDateString } from "@/lib/time";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/s/[slug]/slots">) {
  const { slug } = await ctx.params;
  if (!rateLimit(`slots:${clientKey(req.headers)}`, 60, 60_000)) return jsonError(429, "Çok fazla istek. Lütfen biraz bekleyin.");

  const serviceId = req.nextUrl.searchParams.get("serviceId") ?? "";
  const date = req.nextUrl.searchParams.get("date") ?? "";
  if (!isDateString(date)) return jsonError(400, "Geçersiz tarih");

  const salon = await getSalonBySlug(slug);
  if (!salon || !salon.isActive) return jsonError(404, "Salon bulunamadı");

  const service = await db.query.services.findFirst({
    where: and(eq(services.id, serviceId), eq(services.salonId, salon.id), eq(services.isActive, true)),
  }).catch(() => undefined);
  if (!service) return jsonError(404, "Hizmet bulunamadı");

  const slots = await computeSlots(salon, service, date);
  return NextResponse.json({
    date,
    slots: slots.map((s) => ({
      startsAt: s.startsAt.toISOString(),
      time: formatInZone(s.startsAt, salon.timezone, "HH:mm"),
      staffIds: s.staffIds,
    })),
  });
}
