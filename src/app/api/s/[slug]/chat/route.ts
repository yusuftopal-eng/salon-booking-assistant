import { NextResponse, type NextRequest } from "next/server";
import { answer } from "@/server/assistant";
import { jsonError, zodDetails } from "@/server/http";
import { getActiveServices, getSalonBySlug } from "@/server/salon-data";
import { chatRequestSchema } from "@/lib/validation";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/s/[slug]/chat">) {
  const { slug } = await ctx.params;
  if (!rateLimit(`chat:${clientKey(req.headers)}`, 12, 60_000)) {
    return jsonError(429, "Çok hızlı mesaj gönderiyorsunuz. Lütfen biraz bekleyin.");
  }

  const salon = await getSalonBySlug(slug);
  if (!salon || !salon.isActive) return jsonError(404, "Salon bulunamadı");

  const parsed = chatRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Geçersiz mesaj", zodDetails(parsed.error));
  if (parsed.data.messages.at(-1)?.role !== "user") return jsonError(400, "Son mesaj kullanıcıdan olmalı");

  const services = await getActiveServices(salon.id);
  const result = await answer(salon, services, parsed.data.messages);
  return NextResponse.json(result);
}
