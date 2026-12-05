import { NextResponse, type NextRequest } from "next/server";
import { BookingError, createAppointment } from "@/server/booking";
import { jsonError, zodDetails } from "@/server/http";
import { getSalonBySlug } from "@/server/salon-data";
import { bookingRequestSchema } from "@/lib/validation";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { formatInZone } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/s/[slug]/appointments">) {
  const { slug } = await ctx.params;
  if (!rateLimit(`book:${clientKey(req.headers)}`, 5, 10 * 60_000)) {
    return jsonError(429, "Çok fazla deneme. Lütfen daha sonra tekrar deneyin.");
  }

  const salon = await getSalonBySlug(slug);
  if (!salon || !salon.isActive) return jsonError(404, "Salon bulunamadı");

  const parsed = bookingRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Formda hatalar var", zodDetails(parsed.error));

  try {
    const { appointment, service } = await createAppointment({
      salon,
      serviceId: parsed.data.serviceId,
      staffId: parsed.data.staffId,
      startsAt: new Date(parsed.data.startsAt),
      name: parsed.data.name,
      phone: parsed.data.phone,
      note: parsed.data.note,
      source: parsed.data.source,
    });
    return NextResponse.json(
      {
        id: appointment.id,
        status: appointment.status,
        service: service.name,
        when: formatInZone(appointment.startsAt, salon.timezone, "dd.MM.yyyy HH:mm"),
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof BookingError) return jsonError(err.code === "not_found" ? 404 : 409, err.message);
    console.error(err);
    return jsonError(500, "Beklenmeyen bir hata oluştu");
  }
}
