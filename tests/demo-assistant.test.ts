import { describe, expect, it } from "vitest";
import { demoReply, detectIntent, matchService, normalizeTr, resolveDate, type DemoContext } from "@/lib/demo-assistant";

const ctx: DemoContext = {
  salonName: "Demo Salon",
  address: "Örnek Mah. 1",
  phone: null,
  openingHours: { "1": [["09:00", "20:00"]], "6": [["10:00", "18:00"]], "0": [] },
  services: [
    { id: "laser", name: "Lazer epilasyon tüm vücut", priceTry: 1800, durationMin: 60 },
    { id: "skin", name: "Klasik cilt bakımı", priceTry: 900, durationMin: 60 },
    { id: "brow", name: "Kaş tasarımı", priceTry: 250, durationMin: 15 },
  ],
  today: "2026-12-02", // Wednesday
  timezone: "Europe/Istanbul",
};

describe("demo assistant", () => {
  it("normalizes Turkish characters", () => {
    expect(normalizeTr("ŞİŞLİ Çarşı Güzel")).toBe("sisli carsi guzel");
  });

  it("matches services from partial words", () => {
    expect(matchService("lazer ne kadar?", ctx.services)?.id).toBe("laser");
    expect(matchService("cilt bakımı fiyatı", ctx.services)?.id).toBe("skin");
    expect(matchService("kaşlarımı yaptırmak istiyorum", ctx.services)?.id).toBe("brow");
    expect(matchService("saç boyası", ctx.services)).toBeNull();
  });

  it("resolves relative dates and weekday names", () => {
    expect(resolveDate("yarın uygun musunuz", ctx.today, ctx.timezone)).toBe("2026-12-03");
    expect(resolveDate("bugün", ctx.today, ctx.timezone)).toBe("2026-12-02");
    expect(resolveDate("cumartesi", ctx.today, ctx.timezone)).toBe("2026-12-05");
    expect(resolveDate("pazartesi", ctx.today, ctx.timezone)).toBe("2026-12-07");
    expect(resolveDate("5.1", ctx.today, ctx.timezone)).toBe("2027-01-05");
    expect(resolveDate("selam", ctx.today, ctx.timezone)).toBeNull();
  });

  it("detects intents", () => {
    expect(detectIntent("Lazer kaç TL?", ctx).kind).toBe("price");
    expect(detectIntent("Yarın lazer için boş saat var mı?", ctx).kind).toBe("availability");
    expect(detectIntent("Pazar açık mısınız?", ctx).kind).toBe("hours");
    expect(detectIntent("Neredesiniz?", ctx).kind).toBe("address");
    expect(detectIntent("Kredi kartı geçiyor mu", ctx).kind).toBe("unknown");
  });

  it("answers availability with times from the supplied lookup", async () => {
    const reply = await demoReply("yarın lazer için randevu var mı", ctx, async (id, date) =>
      id === "laser" && date === "2026-12-03" ? ["10:00", "11:30"] : [],
    );
    expect(reply).toContain("10:00, 11:30");
    expect(reply).toContain("3 Aralık Perşembe");
  });

  it("states closed days", async () => {
    expect(await demoReply("Pazar açık mısınız?", ctx, async () => [])).toContain("Pazar günleri kapalıyız");
  });

  it("hands off unknown questions instead of guessing", async () => {
    expect(await demoReply("Kredi kartı geçiyor mu", ctx, async () => [])).toContain("yetkilimize");
  });
});

describe("ambiguous service questions", () => {
  const multi: DemoContext = {
    ...ctx,
    services: [
      { id: "full", name: "Lazer epilasyon tüm vücut", priceTry: 1800, durationMin: 60 },
      { id: "arm", name: "Lazer epilasyon koltuk altı", priceTry: 350, durationMin: 15 },
    ],
  };
  it("lists every matching option instead of guessing one", async () => {
    const reply = await demoReply("Lazer epilasyon ne kadar?", multi, async () => []);
    expect(reply).toContain("1.800 TL");
    expect(reply).toContain("350 TL");
  });
  it("answers a specific option directly", async () => {
    expect(await demoReply("koltuk altı lazer ne kadar", multi, async () => [])).toMatch(/^Lazer epilasyon koltuk altı: 350 TL/);
  });
});
