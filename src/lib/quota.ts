export type QuotaState = "ok" | "warning" | "exceeded" | "blocked";

export interface QuotaLimits {
  soft: number;
  hard: number;
}

export function readLimits(env: Record<string, string | undefined> = process.env): QuotaLimits {
  const soft = Number(env.AI_MONTHLY_SOFT_LIMIT ?? 5000);
  const hard = Number(env.AI_MONTHLY_HARD_LIMIT ?? 7500);
  return { soft: soft > 0 ? soft : 5000, hard: hard > soft ? hard : Math.max(soft, 7500) };
}

/**
 * ok        – below 80% of the included replies
 * warning   – 80%+ of the included replies used
 * exceeded  – over the included amount, billed as overage
 * blocked   – hard cap reached; the assistant falls back to a hand-off message
 */
export function quotaState(used: number, limits: QuotaLimits): QuotaState {
  if (used >= limits.hard) return "blocked";
  if (used >= limits.soft) return "exceeded";
  if (used >= limits.soft * 0.8) return "warning";
  return "ok";
}

export function monthKey(now = new Date(), tz = "Europe/Istanbul"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit" }).format(now);
}
