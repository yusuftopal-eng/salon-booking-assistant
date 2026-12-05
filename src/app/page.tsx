import Link from "next/link";
import { Card } from "@/components/ui";

const FEATURES = [
  {
    title: "7/24 asistan",
    text: "Fiyat, çalışma saati ve boş saat sorularını salonun kendi bilgileriyle anında cevaplar; bilmediğini uydurmaz.",
  },
  {
    title: "Çakışmasız takvim",
    text: "Hizmet süresi, hazırlık süresi, personel saatleri ve cihaz kapasitesi hesaba katılır; aynı saate iki randevu düşmez.",
  },
  {
    title: "Telefon randevuları da aynı yerde",
    text: "Telefonla gelen randevu panele 10 saniyede eklenir; web, asistan ve telefon tek takvimde birleşir.",
  },
  {
    title: "Telefon takvimine aktarım",
    text: "Randevular iPhone, Android ve Google Takvim'e abonelik linkiyle otomatik düşer.",
  },
  {
    title: "Tek dokunuşla hatırlatma",
    text: "Yarınki randevular için hazır WhatsApp hatırlatma mesajı tek dokunuşla açılır.",
  },
  {
    title: "KVKK'ya uygun tasarım",
    text: "Ad ve telefon yapay zekaya gönderilmez; mesajlardaki telefon numaraları otomatik maskelenir.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14">
      <p className="text-sm font-semibold uppercase tracking-wider text-accent">Salon Asistanı</p>
      <h1 className="mt-2 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
        Güzellik salonları için yapay zeka destekli randevu sistemi
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">
        Müşterileriniz uygulama indirmeden, linkten randevu alır. Gece gelen sorulara asistan cevap verir; siz sabah
        sadece onaylarsınız.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link className="rounded-xl bg-accent px-5 py-3 font-semibold text-accent-ink" href="/s/demo">
          Demo salonu aç
        </Link>
        <Link className="rounded-xl border border-line px-5 py-3 font-semibold" href="/panel/login">
          Salon paneli
        </Link>
      </div>
      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <Card key={f.title}>
            <h2 className="font-semibold">{f.title}</h2>
            <p className="mt-2 text-sm text-muted">{f.text}</p>
          </Card>
        ))}
      </div>
    </main>
  );
}
