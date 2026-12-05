import type { WeeklyHours } from "@/db/schema";
import { addDays, weekdayOf } from "./time";

/**
 * Rule-based assistant used when no AI key is configured (local development,
 * demos, tests) and as a fallback when the AI provider is unavailable.
 */

export interface DemoService {
  id: string;
  name: string;
  priceTry: number;
  durationMin: number;
}

export interface DemoContext {
  salonName: string;
  address: string | null;
  phone: string | null;
  openingHours: WeeklyHours;
  services: DemoService[];
  today: string; // YYYY-MM-DD in salon time zone
  timezone: string;
}

export type DemoIntent =
  | { kind: "greeting" }
  | { kind: "price"; services: DemoService[] }
  | { kind: "hours"; date: string | null }
  | { kind: "address" }
  | { kind: "availability"; service: DemoService | null; date: string | null }
  | { kind: "unknown" };

const DAY_NAMES = ["pazar", "pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi"];
const DAY_LABELS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

export function normalizeTr(text: string): string {
  return text
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9\s.:/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Scores how well a service name matches the text (shared words, prefix match on 4+ letters). */
function matchScore(text: string, serviceName: string): number {
  const words = normalizeTr(text).split(" ").filter((w) => w.length >= 3);
  const tokens = normalizeTr(serviceName).split(" ").filter((w) => w.length >= 3);
  let score = 0;
  for (const t of tokens) {
    if (words.some((w) => w === t || (w.length >= 4 && (t.startsWith(w.slice(0, 4)) || w.startsWith(t.slice(0, 4)))))) {
      score += 1;
    }
  }
  return score;
}

/** All services with the best (non-zero) score; several when the question is ambiguous. */
export function matchServices(text: string, services: DemoService[]): DemoService[] {
  const scored = services.map((service) => ({ service, score: matchScore(text, service.name) }));
  const best = Math.max(0, ...scored.map((s) => s.score));
  return best === 0 ? [] : scored.filter((s) => s.score === best).map((s) => s.service);
}

/** The single best-matching service, or null when there is none. */
export function matchService(text: string, services: DemoService[]): DemoService | null {
  return matchServices(text, services)[0] ?? null;
}

/** Resolves "bugün", "yarın", weekday names and dd.mm[.yyyy] to a date string. */
export function resolveDate(text: string, today: string, tz: string): string | null {
  const t = normalizeTr(text);
  if (/\bbugun\b/.test(t)) return today;
  if (/\byarindan sonra\b/.test(t)) return addDays(today, 2);
  if (/\byarin\b/.test(t)) return addDays(today, 1);

  const m = t.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?\b/);
  if (m) {
    const [, d, mo, y] = m;
    const year = y ?? today.slice(0, 4);
    const candidate = `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    if (!y && candidate < today) return `${Number(year) + 1}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    return candidate;
  }

  // Longest names first so "pazartesi" wins over "pazar" and "cumartesi" over "cuma".
  const ordered = DAY_NAMES.map((name, idx) => ({ name, idx })).sort((a, b) => b.name.length - a.name.length);
  for (const { name, idx } of ordered) {
    if (new RegExp(`\\b${name}\\b`).test(t)) {
      const todayIdx = weekdayOf(today, tz);
      const diff = (idx - todayIdx + 7) % 7;
      return addDays(today, diff);
    }
  }
  return null;
}

export function detectIntent(text: string, ctx: DemoContext): DemoIntent {
  const t = normalizeTr(text);
  const matches = matchServices(text, ctx.services);
  const service = matches[0] ?? null;
  const date = resolveDate(text, ctx.today, ctx.timezone);

  if (/\b(musait|bos|randevu|uygun|yer var|saat var|ayarla)\b/.test(t) && (service || date)) {
    return { kind: "availability", service, date };
  }
  if (/\b(fiyat|ucret|kac (tl|lira|para)|ne kadar|kaca)\b/.test(t)) return { kind: "price", services: matches };
  if (/\b(acik|kapali|kacta|calisma saat|saat kac)\b/.test(t)) return { kind: "hours", date };
  if (/\b(nerede|neredesiniz|adres|konum|yol tarifi)\b/.test(t)) return { kind: "address" };
  if (/\b(merhaba|selam|iyi gunler|iyi aksamlar)\b/.test(t)) return { kind: "greeting" };
  if (service) return { kind: "price", services: matches };
  return { kind: "unknown" };
}

export function formatPrice(tl: number): string {
  return `${new Intl.NumberFormat("tr-TR").format(tl)} TL`;
}

export function describeHours(hours: WeeklyHours, weekday: number): string {
  const ranges = hours[String(weekday)] ?? [];
  if (ranges.length === 0) return `${DAY_LABELS[weekday]} günleri kapalıyız.`;
  return `${DAY_LABELS[weekday]} ${ranges.map(([a, b]) => `${a}–${b}`).join(", ")} arası açığız.`;
}

export function weeklyHoursSummary(hours: WeeklyHours): string {
  return [1, 2, 3, 4, 5, 6, 0].map((d) => describeHours(hours, d)).join(" ");
}

export const HANDOFF_MESSAGE =
  "Bunu yetkilimize iletiyorum, en kısa sürede size dönülecek. Randevu için aşağıdaki formu da kullanabilirsiniz.";

/**
 * Produces a reply. `slotsFor` returns "HH:mm" start times for a service on a date
 * (the caller supplies it so this module stays free of database access).
 */
export async function demoReply(
  text: string,
  ctx: DemoContext,
  slotsFor: (serviceId: string, date: string) => Promise<string[]>,
): Promise<string> {
  const intent = detectIntent(text, ctx);
  switch (intent.kind) {
    case "greeting":
      return `Merhaba! ${ctx.salonName} asistanıyım. Fiyat, çalışma saatleri ve boş randevu saatleri için yazabilirsiniz.`;
    case "price": {
      if (intent.services.length === 1) {
        const s = intent.services[0];
        return `${s.name}: ${formatPrice(s.priceTry)} (${s.durationMin} dk). Randevu almak ister misiniz?`;
      }
      const pool = intent.services.length > 1 ? intent.services : ctx.services;
      const list = pool.map((s) => `${s.name} ${formatPrice(s.priceTry)}`).join(", ");
      return `${intent.services.length > 1 ? "Seçenekler" : "Fiyatlarımız"}: ${list}.`;
    }
    case "hours": {
      if (intent.date) return describeHours(ctx.openingHours, weekdayOf(intent.date, ctx.timezone));
      return weeklyHoursSummary(ctx.openingHours);
    }
    case "address":
      return ctx.address ? `Adresimiz: ${ctx.address}.` : HANDOFF_MESSAGE;
    case "availability": {
      if (!intent.service) {
        return `Hangi hizmet için bakayım? Hizmetlerimiz: ${ctx.services.map((s) => s.name).join(", ")}.`;
      }
      const date = intent.date ?? ctx.today;
      const times = await slotsFor(intent.service.id, date);
      const label = formatDateLabel(date, ctx.timezone);
      if (times.length === 0) return `${label} ${intent.service.name} için boş saat kalmadı. Başka bir gün bakmamı ister misiniz?`;
      const shown = times.slice(0, 6).join(", ");
      return `${label} ${intent.service.name} için boş saatler: ${shown}${times.length > 6 ? " ve daha fazlası" : ""}. Saati aşağıdan seçip randevu talebi oluşturabilirsiniz.`;
    }
    default:
      return HANDOFF_MESSAGE;
  }
}

export function formatDateLabel(date: string, tz: string): string {
  const [, m, d] = date.split("-").map(Number);
  const months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  return `${d} ${months[m - 1]} ${DAY_LABELS[weekdayOf(date, tz)]}`;
}
