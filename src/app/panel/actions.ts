"use server";

import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { appointments, salons } from "@/db/schema";
import { clearSession, getSession, setSession } from "@/lib/session";
import { manualAppointmentSchema } from "@/lib/validation";
import { normalizeTrPhone } from "@/lib/privacy";
import { zonedInstant } from "@/lib/time";
import { BookingError, createAppointment } from "@/server/booking";

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export interface ActionState {
  error?: string;
  ok?: string;
  /** What the user typed, sent back on errors: React resets a form after its action runs. */
  values?: Record<string, string>;
}

const typed = (formData: FormData, ...keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));

export async function login(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const slug = String(formData.get("slug") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const salon = slug
    ? await db.query.salons.findFirst({ where: eq(salons.slug, slug) })
    : undefined;
  // Compare against a dummy hash when the salon does not exist to keep timing similar.
  const hash = salon?.passwordHash ?? DUMMY_HASH;
  const valid = await bcrypt.compare(password, hash);
  if (!salon || !valid)
    return { error: "Salon adresi veya şifre hatalı.", values: { slug } };
  await setSession({ salonId: salon.id, slug: salon.slug });
  redirect("/panel");
}

export async function logout() {
  await clearSession();
  redirect("/panel/login");
}

async function requireSalon() {
  const session = await getSession();
  if (!session) redirect("/panel/login");
  const salon = await db.query.salons.findFirst({
    where: eq(salons.id, session.salonId),
  });
  if (!salon) redirect("/panel/login");
  return salon;
}

const STATUSES = ["confirmed", "cancelled", "no_show", "completed"] as const;

export async function setStatus(formData: FormData) {
  const salon = await requireSalon();
  const id = String(formData.get("id"));
  const status = String(formData.get("status")) as (typeof STATUSES)[number];
  if (!STATUSES.includes(status)) return;
  await db
    .update(appointments)
    .set({ status })
    .where(and(eq(appointments.id, id), eq(appointments.salonId, salon.id)));
  revalidatePath("/panel");
}

export async function addPhoneAppointment(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const salon = await requireSalon();
  const values = typed(
    formData,
    "serviceId",
    "staffId",
    "date",
    "time",
    "name",
    "phone",
    "note",
  );
  const parsed = manualAppointmentSchema.safeParse(
    Object.fromEntries(formData),
  );
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Eksik bilgi", values };
  const phone = normalizeTrPhone(parsed.data.phone);
  if (!phone) return { error: "Geçerli bir cep telefonu girin.", values };
  try {
    await createAppointment({
      salon,
      serviceId: parsed.data.serviceId,
      staffId: parsed.data.staffId,
      startsAt: zonedInstant(
        parsed.data.date,
        parsed.data.time,
        salon.timezone,
      ),
      name: parsed.data.name,
      phone,
      note: parsed.data.note,
      source: "phone",
      bypassPublicRules: true,
    });
  } catch (err) {
    if (err instanceof BookingError) return { error: err.message, values };
    throw err;
  }
  revalidatePath("/panel");
  return { ok: "Randevu eklendi." };
}

export async function toggleActive() {
  const salon = await requireSalon();
  await db
    .update(salons)
    .set({ isActive: !salon.isActive })
    .where(eq(salons.id, salon.id));
  revalidatePath("/panel");
}
