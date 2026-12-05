/**
 * Removes personal contact details before text is sent to the AI provider.
 * Names and phone numbers are collected through the booking form and stored
 * only in our own database, so the model never needs them.
 */
const PHONE_RE = /(?:\+?90[\s-]?)?\(?0?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g;
const GENERIC_PHONE_RE = /\b\d[\d\s-]{8,}\d\b/g;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TCKN_RE = /\b[1-9]\d{10}\b/g;

export function maskPersonalData(text: string): string {
  return text
    .replace(EMAIL_RE, "[e-posta]")
    .replace(TCKN_RE, "[kimlik no]")
    .replace(PHONE_RE, "[telefon]")
    .replace(GENERIC_PHONE_RE, "[telefon]");
}

/** Normalises Turkish mobile numbers to +905XXXXXXXXX; returns null when invalid. */
export function normalizeTrPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const local = digits.startsWith("90") ? digits.slice(2) : digits.startsWith("0") ? digits.slice(1) : digits;
  if (!/^5\d{9}$/.test(local)) return null;
  return `+90${local}`;
}

export function displayPhone(e164: string): string {
  const local = e164.replace(/^\+90/, "0");
  return local.replace(/^(\d{4})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
}
