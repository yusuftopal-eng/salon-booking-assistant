import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE = "panel_session";
const MAX_AGE_S = 60 * 60 * 12;

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(value);
}

export interface PanelSession {
  salonId: string;
  slug: string;
}

export async function createSessionToken(session: PanelSession): Promise<string> {
  return new SignJWT({ slug: session.slug })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.salonId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(secret());
}

export async function verifySessionToken(token: string | undefined): Promise<PanelSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.slug !== "string") return null;
    return { salonId: payload.sub, slug: payload.slug };
  } catch {
    return null;
  }
}

export async function setSession(session: PanelSession): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, await createSessionToken(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function getSession(): Promise<PanelSession | null> {
  const jar = await cookies();
  return verifySessionToken(jar.get(COOKIE)?.value);
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export const SESSION_COOKIE = COOKIE;
