import Anthropic from "@anthropic-ai/sdk";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage, salons, services as servicesTable } from "@/db/schema";
import {
  HANDOFF_MESSAGE,
  demoReply,
  formatDateLabel,
  formatPrice,
  resolveDate,
  weeklyHoursSummary,
  type DemoContext,
} from "@/lib/demo-assistant";
import { maskPersonalData } from "@/lib/privacy";
import { monthKey, quotaState, readLimits, type QuotaState } from "@/lib/quota";
import { formatInZone, isDateString, toDateString } from "@/lib/time";
import { computeSlots } from "./booking";

type Salon = typeof salons.$inferSelect;
type Service = typeof servicesTable.$inferSelect;

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantResult {
  reply: string;
  mode: "ai" | "demo" | "fallback";
  quota: QuotaState;
}

async function slotTimes(salon: Salon, service: Service, date: string): Promise<string[]> {
  const slots = await computeSlots(salon, service, date);
  return slots.map((s) => formatInZone(s.startsAt, salon.timezone, "HH:mm"));
}

/** Increments this month's reply counter and returns the new total. */
async function recordReply(salonId: string, month: string): Promise<number> {
  const [row] = await db
    .insert(aiUsage)
    .values({ salonId, month, replies: 1 })
    .onConflictDoUpdate({ target: [aiUsage.salonId, aiUsage.month], set: { replies: sql`${aiUsage.replies} + 1` } })
    .returning({ replies: aiUsage.replies });
  return row.replies;
}

async function currentUsage(salonId: string, month: string): Promise<number> {
  const row = await db.query.aiUsage.findFirst({
    where: (u, { and, eq }) => and(eq(u.salonId, salonId), eq(u.month, month)),
  });
  return row?.replies ?? 0;
}

export function buildSystemPrompt(salon: Salon, services: Service[], today: string): string {
  const list = services
    .map((s) => `- ${s.name}: ${formatPrice(s.priceTry)}, ${s.durationMin} dk${s.description ? ` (${s.description})` : ""}`)
    .join("\n");
  return [
    `Sen "${salon.name}" adlı güzellik salonunun yapay zeka asistanısın. Bugün ${formatDateLabel(today, salon.timezone)} (${today}).`,
    "Kurallar:",
    "- Türkçe, sıcak ve kısa cevap ver (en fazla 3 cümle).",
    "- Yalnızca aşağıdaki salon bilgilerini kullan. Bilgide olmayan bir şey sorulursa uydurma; yetkiliye iletileceğini söyle.",
    "- Sağlıkla ilgili sorularda kesin bilgi verme, uzmana yönlendir. Müşteriden sağlık bilgisi isteme.",
    "- Fiyat pazarlığı yapma. Rakip salonlar hakkında konuşma.",
    "- Boş saat sorulursa find_available_slots aracını kullan; tarihi her zaman açıkça yaz (örn. 7 Kasım Cumartesi).",
    "- Randevu kesinleştirme. Müşteriye saati seçip sayfadaki formu doldurmasını söyle; ad ve telefon isteme.",
    "",
    `Adres: ${salon.address ?? "belirtilmedi"}`,
    `Çalışma saatleri: ${weeklyHoursSummary(salon.openingHours)}`,
    "Hizmetler:",
    list,
    salon.knowledge ? `\nEk bilgiler:\n${salon.knowledge}` : "",
  ].join("\n");
}

const TOOLS: Anthropic.Tool[] = [
  {
    name: "find_available_slots",
    description:
      "Returns free start times (HH:mm, salon local time) for one service on one date. Use for any question about availability.",
    input_schema: {
      type: "object",
      properties: {
        service_name: { type: "string", description: "Service name exactly as listed in the salon's services." },
        date: { type: "string", description: "Date as YYYY-MM-DD." },
      },
      required: ["service_name", "date"],
    },
  },
];

async function aiReply(salon: Salon, services: Service[], messages: ChatMessage[], today: string): Promise<string> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 20_000 });
  const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5";
  const convo: Anthropic.MessageParam[] = messages.map((m) => ({ role: m.role, content: maskPersonalData(m.content) }));

  for (let round = 0; round < 3; round++) {
    const res = await client.messages.create({
      model,
      max_tokens: 400,
      system: [{ type: "text", text: buildSystemPrompt(salon, services, today), cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages: convo,
    });

    const toolUses = res.content.filter((c): c is Anthropic.ToolUseBlock => c.type === "tool_use");
    if (res.stop_reason !== "tool_use" || toolUses.length === 0) {
      const text = res.content
        .filter((c): c is Anthropic.TextBlock => c.type === "text")
        .map((c) => c.text)
        .join("\n")
        .trim();
      return text || HANDOFF_MESSAGE;
    }

    convo.push({ role: "assistant", content: res.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const use of toolUses) {
      const input = use.input as { service_name?: string; date?: string };
      const service = services.find(
        (s) => s.name.toLocaleLowerCase("tr") === String(input.service_name ?? "").toLocaleLowerCase("tr"),
      );
      let content: string;
      if (!service) content = `Hizmet bulunamadı. Geçerli hizmetler: ${services.map((s) => s.name).join(", ")}`;
      else if (!input.date || !isDateString(input.date)) content = "Geçersiz tarih. YYYY-MM-DD kullan.";
      else {
        const times = await slotTimes(salon, service, input.date);
        content = times.length ? `Boş saatler: ${times.join(", ")}` : "Bu tarihte boş saat yok.";
      }
      results.push({ type: "tool_result", tool_use_id: use.id, content });
    }
    convo.push({ role: "user", content: results });
  }
  return HANDOFF_MESSAGE;
}

export async function answer(salon: Salon, services: Service[], messages: ChatMessage[]): Promise<AssistantResult> {
  const now = new Date();
  const today = toDateString(now, salon.timezone);
  const month = monthKey(now, salon.timezone);
  const limits = readLimits();
  const last = messages[messages.length - 1]?.content ?? "";

  const used = await currentUsage(salon.id, month);
  if (quotaState(used, limits) === "blocked") {
    return { reply: HANDOFF_MESSAGE, mode: "fallback", quota: "blocked" };
  }

  const ctx: DemoContext = {
    salonName: salon.name,
    address: salon.address,
    phone: salon.phone,
    openingHours: salon.openingHours,
    services,
    today,
    timezone: salon.timezone,
  };
  const demo = () =>
    demoReply(last, ctx, async (serviceId, date) => {
      const service = services.find((s) => s.id === serviceId);
      return service ? slotTimes(salon, service, date) : [];
    });

  let reply: string;
  let mode: AssistantResult["mode"];
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      reply = await aiReply(salon, services, messages, today);
      mode = "ai";
    } catch (err) {
      console.error("AI provider error, falling back to demo assistant", err);
      reply = await demo();
      mode = "fallback";
    }
  } else {
    reply = await demo();
    mode = "demo";
  }

  const total = await recordReply(salon.id, month);
  return { reply, mode, quota: quotaState(total, limits) };
}

/** Exposed for the chat route so the UI can offer a date chip after a reply. */
export function suggestDate(text: string, salon: Salon): string | null {
  return resolveDate(text, toDateString(new Date(), salon.timezone), salon.timezone);
}
