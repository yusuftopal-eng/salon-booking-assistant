import { z } from "zod";
import { isDateString } from "./time";
import { normalizeTrPhone } from "./privacy";

export const dateParam = z.string().refine(isDateString, "Geçersiz tarih (YYYY-AA-GG)");

export const bookingRequestSchema = z.object({
  serviceId: z.uuid(),
  staffId: z.uuid().optional(),
  startsAt: z.iso.datetime({ offset: true }),
  name: z.string().trim().min(2, "Ad en az 2 karakter olmalı").max(80),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = normalizeTrPhone(v);
      if (!n) {
        ctx.addIssue({ code: "custom", message: "Geçerli bir cep telefonu girin (05xx xxx xx xx)" });
        return z.NEVER;
      }
      return n;
    }),
  note: z.string().trim().max(300).optional().default(""),
  source: z.enum(["web", "chat"]).default("web"),
  consent: z.literal(true, { error: "Aydınlatma metnini onaylamanız gerekiyor" }),
});

export type BookingRequest = z.infer<typeof bookingRequestSchema>;

export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(1000),
      }),
    )
    .min(1)
    .max(20),
});

export const manualAppointmentSchema = z.object({
  serviceId: z.uuid(),
  staffId: z.uuid(),
  date: dateParam,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim(),
  note: z.string().trim().max(300).optional().default(""),
});
