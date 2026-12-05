import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingApp } from "@/components/booking-app";
import { getActiveServices, getSalonBySlug } from "@/server/salon-data";
import { addDays, toDateString, weekdayOf } from "@/lib/time";

export const dynamic = "force-dynamic";

const WEEKDAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export async function generateMetadata(props: PageProps<"/s/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const salon = await getSalonBySlug(slug);
  return { title: salon ? `${salon.name} · Randevu` : "Salon bulunamadı" };
}

export default async function SalonPage(props: PageProps<"/s/[slug]">) {
  const { slug } = await props.params;
  const salon = await getSalonBySlug(slug);
  if (!salon) notFound();

  if (!salon.isActive) {
    return (
      <main className="mx-auto grid max-w-lg flex-1 place-items-center p-6 text-center">
        <div>
          <h1 className="text-2xl font-semibold">{salon.name}</h1>
          <p className="mt-2 text-muted">Bu sayfa artık aktif değil. Randevu için salonu telefonla arayabilirsiniz.</p>
        </div>
      </main>
    );
  }

  const services = await getActiveServices(salon.id);
  const today = toDateString(new Date(), salon.timezone);
  const days = Array.from({ length: Math.min(14, salon.bookingWindowDays + 1) }, (_, i) => {
    const date = addDays(today, i);
    const [, m, d] = date.split("-").map(Number);
    return {
      date,
      label: `${d} ${MONTHS[m - 1]}`,
      weekday: i === 0 ? "Bugün" : i === 1 ? "Yarın" : WEEKDAYS[weekdayOf(date, salon.timezone)],
    };
  });

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-accent">Online randevu</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{salon.name}</h1>
        {salon.address && <p className="mt-1 text-muted">{salon.address}</p>}
      </header>
      <BookingApp
        slug={salon.slug}
        salonName={salon.name}
        services={services.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          durationMin: s.durationMin,
          priceTry: s.priceTry,
        }))}
        days={days}
        privacyUrl={`/s/${salon.slug}/gizlilik`}
      />
    </main>
  );
}
