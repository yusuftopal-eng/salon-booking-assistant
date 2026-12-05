"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Field, Input, cx } from "./ui";
import { ChatPanel } from "./chat-panel";

export interface PublicService {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  priceTry: number;
}

interface SlotDto {
  startsAt: string;
  time: string;
  staffIds: string[];
}

interface Props {
  slug: string;
  salonName: string;
  services: PublicService[];
  days: { date: string; label: string; weekday: string }[];
  privacyUrl: string;
}

const price = (tl: number) => `${new Intl.NumberFormat("tr-TR").format(tl)} TL`;

export function BookingApp({ slug, salonName, services, days, privacyUrl }: Props) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [date, setDate] = useState(days[0]?.date ?? "");
  const key = `${serviceId}|${date}`;
  const [result, setResult] = useState<{ key: string; slots: SlotDto[] } | null>(null);
  const [picked, setPicked] = useState<{ key: string; slot: SlotDto } | null>(null);
  const slots = result?.key === key ? result.slots : null;
  const loading = result?.key !== key;
  const slot = picked?.key === key ? picked.slot : null;
  const setSlot = (s: SlotDto) => setPicked({ key, slot: s });
  const [form, setForm] = useState({ name: "", phone: "", note: "", consent: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ when: string; service: string; status: string } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const service = useMemo(() => services.find((s) => s.id === serviceId), [services, serviceId]);

  useEffect(() => {
    if (!serviceId || !date) return;
    const ctrl = new AbortController();
    const requestKey = `${serviceId}|${date}`;
    fetch(`/api/s/${slug}/slots?serviceId=${serviceId}&date=${date}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((data: { slots: SlotDto[] }) => setResult({ key: requestKey, slots: data.slots }))
      .catch((e) => {
        if (e?.name !== "AbortError") setResult({ key: requestKey, slots: [] });
      });
    return () => ctrl.abort();
  }, [slug, serviceId, date]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slot || !service) return;
    setSubmitting(true);
    setErrors({});
    setBanner(null);
    const res = await fetch(`/api/s/${slug}/appointments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serviceId: service.id,
        startsAt: slot.startsAt,
        name: form.name,
        phone: form.phone,
        note: form.note,
        consent: form.consent,
        source: "web",
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (res.ok) {
      setDone(data);
      return;
    }
    if (Array.isArray(data.details)) {
      setErrors(Object.fromEntries(data.details.map((d: { path: string; message: string }) => [d.path, d.message])));
    }
    setBanner(data.error ?? "Randevu oluşturulamadı.");
    if (res.status === 409) {
      setResult({ key, slots: (slots ?? []).filter((s) => s.startsAt !== slot.startsAt) });
      setPicked(null);
    }
  }

  if (done) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-good/15 text-2xl text-good">✓</div>
        <h2 className="text-xl font-semibold">Talebiniz alındı</h2>
        <p className="mt-2 text-muted">
          {done.service} · {done.when}
        </p>
        <p className="mt-3 text-sm">
          {done.status === "confirmed"
            ? "Randevunuz onaylandı. Görüşmek üzere!"
            : `${salonName} talebinizi onayladığında size bilgi verilecek.`}
        </p>
        <Button className="mt-5" variant="ghost" onClick={() => location.reload()}>
          Yeni randevu
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="grid min-w-0 gap-6 [&>*]:min-w-0">
        <Card>
          <h2 className="mb-3 text-lg font-semibold">1. Hizmet seçin</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setServiceId(s.id)}
                className={cx(
                  "rounded-xl border p-3 text-left transition",
                  s.id === serviceId ? "border-accent bg-accent-soft" : "border-line hover:border-accent",
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{s.name}</span>
                  <span className="text-sm font-semibold text-accent">{price(s.priceTry)}</span>
                </div>
                <div className="mt-1 text-xs text-muted">
                  {s.durationMin} dk{s.description ? ` · ${s.description}` : ""}
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">2. Gün ve saat</h2>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            {days.map((d) => (
              <button
                key={d.date}
                type="button"
                onClick={() => setDate(d.date)}
                className={cx(
                  "min-w-16 rounded-xl border px-3 py-2 text-center text-sm",
                  d.date === date ? "border-accent bg-accent text-accent-ink" : "border-line hover:border-accent",
                )}
              >
                <div className="text-xs opacity-80">{d.weekday}</div>
                <div className="font-semibold">{d.label}</div>
              </button>
            ))}
          </div>
          <div className="mt-3 min-h-16" aria-live="polite">
            {loading && <p className="text-sm text-muted">Boş saatler yükleniyor…</p>}
            {!loading && slots?.length === 0 && <p className="text-sm text-muted">Bu gün için boş saat yok. Başka bir gün seçin.</p>}
            {!loading && slots && slots.length > 0 && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.map((s) => (
                  <button
                    key={s.startsAt}
                    type="button"
                    onClick={() => setSlot(s)}
                    className={cx(
                      "rounded-lg border py-2 text-sm font-medium tabular-nums",
                      slot?.startsAt === s.startsAt ? "border-accent bg-accent text-accent-ink" : "border-line hover:border-accent",
                    )}
                  >
                    {s.time}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">3. Bilgileriniz</h2>
          {slot && service ? (
            <p className="mb-4 text-sm">
              <Badge tone="accent">{service.name}</Badge>{" "}
              <span className="text-muted">
                {days.find((d) => d.date === date)?.weekday} {days.find((d) => d.date === date)?.label} · {slot.time}
              </span>
            </p>
          ) : (
            <p className="mb-4 text-sm text-muted">Önce bir saat seçin.</p>
          )}
          <form onSubmit={submit} className="grid gap-3">
            <Field label="Ad soyad" error={errors.name}>
              <Input
                required
                autoComplete="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Cep telefonu" hint="Randevu bilgisi bu numaraya iletilir." error={errors.phone}>
              <Input
                required
                inputMode="tel"
                autoComplete="tel"
                placeholder="05xx xxx xx xx"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field label="Not (isteğe bağlı)" hint="Lütfen sağlık bilgisi yazmayın." error={errors.note}>
              <Input maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.consent}
                onChange={(e) => setForm({ ...form, consent: e.target.checked })}
              />
              <span>
                <a href={privacyUrl} target="_blank" className="underline">
                  Aydınlatma metnini
                </a>{" "}
                okudum. Randevu salon onayıyla kesinleşir; fiyatlar bilgi amaçlıdır.
              </span>
            </label>
            {errors.consent && <span className="text-xs text-bad">{errors.consent}</span>}
            {banner && <p className="rounded-lg bg-bad/10 p-2 text-sm text-bad">{banner}</p>}
            <Button type="submit" disabled={!slot || submitting}>
              {submitting ? "Gönderiliyor…" : "Randevu talebi gönder"}
            </Button>
          </form>
        </Card>
      </div>

      <ChatPanel slug={slug} salonName={salonName} />
    </div>
  );
}
