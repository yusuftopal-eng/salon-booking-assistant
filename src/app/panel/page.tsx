import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { aiUsage, appointments, salons } from "@/db/schema";
import { Badge, Button, Card } from "@/components/ui";
import { getSession } from "@/lib/session";
import { addDays, formatInZone, isDateString, toDateString, zonedInstant } from "@/lib/time";
import { displayPhone } from "@/lib/privacy";
import { monthKey, quotaState, readLimits } from "@/lib/quota";
import { getActiveServices, getStaffSpecs } from "@/server/salon-data";
import { logout, setStatus, toggleActive } from "./actions";
import { PhoneAppointmentForm } from "./phone-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Panel" };

const STATUS_LABEL = {
  requested: { text: "Onay bekliyor", tone: "warn" },
  confirmed: { text: "Onaylı", tone: "good" },
  cancelled: { text: "İptal", tone: "bad" },
  no_show: { text: "Gelmedi", tone: "bad" },
  completed: { text: "Tamamlandı", tone: "neutral" },
} as const;

const SOURCE_LABEL = { web: "Randevu sayfası", chat: "Asistan", phone: "Telefon", instagram: "Instagram", whatsapp: "WhatsApp" };

function reminderLink(phone: string, salonName: string, service: string, when: string) {
  const text = `Merhaba, ${salonName} olarak ${when} tarihindeki ${service} randevunuzu hatırlatmak isteriz. Görüşmek üzere!`;
  return `https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`;
}

export default async function PanelPage(props: PageProps<"/panel">) {
  const session = await getSession();
  if (!session) redirect("/panel/login");
  const salon = await db.query.salons.findFirst({ where: eq(salons.id, session.salonId) });
  if (!salon) redirect("/panel/login");

  const tz = salon.timezone;
  const today = toDateString(new Date(), tz);
  const sp = await props.searchParams;
  const day = typeof sp.d === "string" && isDateString(sp.d) ? sp.d : today;
  const tomorrow = addDays(today, 1);

  const [dayRows, tomorrowRows, services, staffSpecs, usage] = await Promise.all([
    db.query.appointments.findMany({
      where: and(
        eq(appointments.salonId, salon.id),
        gte(appointments.startsAt, zonedInstant(day, "00:00", tz)),
        lt(appointments.startsAt, zonedInstant(addDays(day, 1), "00:00", tz)),
      ),
      with: { customer: true, service: true, staff: true },
      orderBy: [asc(appointments.startsAt)],
    }),
    db.query.appointments.findMany({
      where: and(
        eq(appointments.salonId, salon.id),
        eq(appointments.status, "confirmed"),
        gte(appointments.startsAt, zonedInstant(tomorrow, "00:00", tz)),
        lt(appointments.startsAt, zonedInstant(addDays(tomorrow, 1), "00:00", tz)),
      ),
      with: { customer: true, service: true },
      orderBy: [asc(appointments.startsAt)],
    }),
    getActiveServices(salon.id),
    getStaffSpecs(salon.id),
    db.query.aiUsage.findFirst({
      where: and(eq(aiUsage.salonId, salon.id), eq(aiUsage.month, monthKey(new Date(), tz))),
    }),
  ]);

  const pending = dayRows.filter((a) => a.status === "requested").length;
  const limits = readLimits();
  const used = usage?.replies ?? 0;
  const qState = quotaState(used, limits);
  const bookingUrl = `/s/${salon.slug}`;
  const h = await headers();
  const origin = process.env.PUBLIC_BASE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const icsUrl = `${origin}/api/ics/${salon.icsToken}.ics`;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{salon.name}</h1>
          <p className="text-sm text-muted">
            {salon.isActive ? "Randevu sayfası açık" : "Randevu sayfası kapalı"} ·{" "}
            <Link className="underline" href={bookingUrl} target="_blank">
              randevu linki
            </Link>
          </p>
        </div>
        <div className="flex gap-2">
          <form action={toggleActive}>
            <Button variant="ghost" type="submit">
              {salon.isActive ? "Sayfayı kapat" : "Sayfayı aç"}
            </Button>
          </form>
          <form action={logout}>
            <Button variant="ghost" type="submit">
              Çıkış
            </Button>
          </form>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="grid gap-4">
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link className="rounded-lg border border-line px-2 py-1 text-sm" href={`/panel?d=${addDays(day, -1)}`}>
                  ←
                </Link>
                <h2 className="text-lg font-semibold">
                  {formatInZone(zonedInstant(day, "12:00", tz), tz, "dd.MM.yyyy")}
                  {day === today && " · Bugün"}
                </h2>
                <Link className="rounded-lg border border-line px-2 py-1 text-sm" href={`/panel?d=${addDays(day, 1)}`}>
                  →
                </Link>
              </div>
              {pending > 0 && <Badge tone="warn">{pending} talep onay bekliyor</Badge>}
            </div>

            {dayRows.length === 0 ? (
              <p className="text-sm text-muted">Bu gün için randevu yok.</p>
            ) : (
              <ul className="divide-y divide-line">
                {dayRows.map((a) => {
                  const label = STATUS_LABEL[a.status];
                  return (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            {formatInZone(a.startsAt, tz, "HH:mm")}–{formatInZone(a.endsAt, tz, "HH:mm")}
                          </span>
                          <Badge tone={label.tone}>{label.text}</Badge>
                        </div>
                        <div className="text-sm">
                          {a.service.name} · {a.staff.name}
                        </div>
                        <div className="text-xs text-muted">
                          {a.customer.name} · {displayPhone(a.customer.phone)} · {SOURCE_LABEL[a.source]}
                          {a.note ? ` · “${a.note}”` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {a.status === "requested" && <StatusButton id={a.id} status="confirmed" label="Onayla" />}
                        {(a.status === "requested" || a.status === "confirmed") && (
                          <StatusButton id={a.id} status="cancelled" label="İptal" danger />
                        )}
                        {a.status === "confirmed" && <StatusButton id={a.id} status="no_show" label="Gelmedi" />}
                        {a.status === "confirmed" && <StatusButton id={a.id} status="completed" label="Tamamlandı" />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-semibold">Telefonla gelen randevu</h2>
            <PhoneAppointmentForm
              date={day}
              services={services.map((s) => ({ id: s.id, name: s.name }))}
              staff={staffSpecs.map((s) => ({ id: s.id, name: s.name, serviceIds: s.serviceIds }))}
            />
          </Card>
        </section>

        <aside className="grid content-start gap-4">
          <Card>
            <h2 className="mb-1 font-semibold">Yarınki hatırlatmalar</h2>
            <p className="mb-3 text-xs text-muted">Düğmeye basınca hazır mesaj WhatsApp&apos;ta açılır.</p>
            {tomorrowRows.length === 0 ? (
              <p className="text-sm text-muted">Yarın onaylı randevu yok.</p>
            ) : (
              <ul className="grid gap-2">
                {tomorrowRows.map((a) => {
                  const when = formatInZone(a.startsAt, tz, "dd.MM HH:mm");
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">
                        {formatInZone(a.startsAt, tz, "HH:mm")} {a.customer.name}
                      </span>
                      <a
                        className="shrink-0 rounded-lg bg-good/15 px-2 py-1 text-xs font-semibold text-good"
                        href={reminderLink(a.customer.phone, salon.name, a.service.name, when)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        WhatsApp
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-2 font-semibold">Asistan kullanımı (bu ay)</h2>
            <div className="text-2xl font-semibold tabular-nums">
              {used.toLocaleString("tr-TR")} <span className="text-sm font-normal text-muted">/ {limits.soft.toLocaleString("tr-TR")}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
              <div
                className={qState === "ok" ? "h-full bg-good" : qState === "warning" ? "h-full bg-warn" : "h-full bg-bad"}
                style={{ width: `${Math.min(100, (used / limits.soft) * 100)}%` }}
              />
            </div>
            {qState !== "ok" && (
              <p className="mt-2 text-xs text-warn">
                {qState === "blocked"
                  ? "Aylık sınır doldu; mesajlar size iletiliyor."
                  : qState === "exceeded"
                    ? "Dahil olan kota aşıldı; aşım ücretlendirilir."
                    : "Kotanın %80'ine ulaşıldı."}
              </p>
            )}
          </Card>

          <Card>
            <h2 className="mb-2 font-semibold">Telefon takvimine ekle</h2>
            <p className="mb-2 text-xs text-muted">
              Bu adresi iPhone (Ayarlar › Takvim › Hesaplar › Abone olunan takvim) veya Google Takvim&apos;e
              (Diğer takvimler › URL ile) ekleyin.
            </p>
            <code className="block break-all rounded-lg bg-bg p-2 text-xs">{icsUrl}</code>
          </Card>
        </aside>
      </div>
    </main>
  );
}

function StatusButton({ id, status, label, danger }: { id: string; status: string; label: string; danger?: boolean }) {
  return (
    <form action={setStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={danger ? "danger" : "ghost"} className="px-3 py-1 text-xs">
        {label}
      </Button>
    </form>
  );
}
