import { notFound } from "next/navigation";
import { getSalonBySlug } from "@/server/salon-data";

export const dynamic = "force-dynamic";

export default async function PrivacyPage(props: PageProps<"/s/[slug]/gizlilik">) {
  const { slug } = await props.params;
  const salon = await getSalonBySlug(slug);
  if (!salon) notFound();

  return (
    <main className="mx-auto max-w-2xl flex-1 space-y-4 px-4 py-10 text-sm leading-6">
      <h1 className="text-2xl font-semibold">{salon.name} Kişisel Verilerin Korunması Aydınlatma Metni</h1>
      <p>
        Veri sorumlusu {salon.name}
        {salon.address ? ` (${salon.address})` : ""}&apos;dır. Bu sayfada yazdığınız ad, soyad, telefon numarası,
        randevu bilgileri ve mesajlarınız; randevunuzu oluşturmak, size bilgi vermek ve randevunuzu hatırlatmak
        amacıyla, bir sözleşmenin kurulması için gerekli olması hukuki sebebine dayanılarak (KVKK m.5/2-c) elektronik
        ortamda işlenir.
      </p>
      <p>
        Verileriniz yalnızca randevu sistemini işleten hizmet sağlayıcımıza ve sunucu sağlayıcısına aktarılır.
        Sorularınıza cevap verilebilmesi için mesaj metniniz, ad ve telefon bilgisi çıkarılarak yapay zeka hizmet
        sağlayıcısına iletilir. Sohbet mesajları sistemimizde saklanmaz.
      </p>
      <p>
        KVKK m.11 uyarınca verilerinizin işlenip işlenmediğini öğrenme, düzeltilmesini veya silinmesini isteme ve diğer
        haklarınızı kullanmak için salona başvurabilirsiniz{salon.phone ? ` (${salon.phone})` : ""}.
      </p>
    </main>
  );
}
