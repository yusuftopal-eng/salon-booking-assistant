/**
 * Creates a demo salon ("demo") with services, staff and a laser device.
 * Panel login: slug "demo", password from DEMO_PASSWORD (default "demo1234").
 */
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";

const weekdays = (ranges: [string, string][]) => ({
  "1": ranges,
  "2": ranges,
  "3": ranges,
  "4": ranges,
  "5": ranges,
  "6": ranges,
});

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  await db.delete(schema.salons).where(eq(schema.salons.slug, "demo"));

  const [salon] = await db
    .insert(schema.salons)
    .values({
      slug: "demo",
      name: "Demo Güzellik Salonu",
      phone: "0500 000 00 00",
      address: "Örnek Mah. Demo Sk. No:1",
      openingHours: weekdays([["09:00", "20:00"]]),
      knowledge: [
        "Kampanya: İlk gelişte cilt bakımında %15 indirim.",
        "Ödeme: nakit veya kredi kartı (3 taksit).",
        "Lazer öncesi 24 saat güneşe çıkılmamalı; bölge önceden tıraş edilmeli.",
        "Otopark: binanın arkasında ücretsiz.",
      ].join("\n"),
      passwordHash: await bcrypt.hash(process.env.DEMO_PASSWORD ?? "demo1234", 10),
      icsToken: randomBytes(16).toString("hex"),
    })
    .returning();

  const [laser] = await db.insert(schema.resources).values({ salonId: salon.id, name: "Lazer cihazı", capacity: 1 }).returning();

  const services = await db
    .insert(schema.services)
    .values([
      { salonId: salon.id, name: "Lazer epilasyon tüm vücut", durationMin: 60, bufferMin: 10, priceTry: 1800, resourceId: laser.id },
      { salonId: salon.id, name: "Lazer epilasyon koltuk altı", durationMin: 15, bufferMin: 5, priceTry: 350, resourceId: laser.id },
      { salonId: salon.id, name: "Klasik cilt bakımı", durationMin: 60, bufferMin: 10, priceTry: 900, description: "Temizlik, peeling ve maske" },
      { salonId: salon.id, name: "Hydrafacial", durationMin: 45, bufferMin: 10, priceTry: 1400, description: "Derin temizlik ve nem" },
      { salonId: salon.id, name: "Kalıcı oje", durationMin: 45, bufferMin: 5, priceTry: 450 },
      { salonId: salon.id, name: "Kaş tasarımı", durationMin: 15, bufferMin: 0, priceTry: 250 },
    ])
    .returning();

  const byName = (n: string) => services.find((s) => s.name.startsWith(n))!.id;

  const [aleyna, deniz] = await db
    .insert(schema.staff)
    .values([
      { salonId: salon.id, name: "Aleyna", weeklyHours: weekdays([["09:00", "17:00"]]) },
      { salonId: salon.id, name: "Deniz", weeklyHours: { ...weekdays([["12:00", "20:00"]]), "1": [] } },
    ])
    .returning();

  await db.insert(schema.staffServices).values([
    { staffId: aleyna.id, serviceId: byName("Lazer epilasyon tüm") },
    { staffId: aleyna.id, serviceId: byName("Lazer epilasyon kol") },
    { staffId: aleyna.id, serviceId: byName("Klasik") },
    { staffId: aleyna.id, serviceId: byName("Hydra") },
    { staffId: deniz.id, serviceId: byName("Lazer epilasyon tüm") },
    { staffId: deniz.id, serviceId: byName("Kalıcı") },
    { staffId: deniz.id, serviceId: byName("Kaş") },
    { staffId: deniz.id, serviceId: byName("Klasik") },
  ]);

  console.log(`Seeded salon "${salon.name}" → /s/${salon.slug} (panel password: ${process.env.DEMO_PASSWORD ?? "demo1234"})`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
