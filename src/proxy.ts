import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/** Optimistic check: unauthenticated visitors are sent to the login page. Pages verify again. */
export async function proxy(request: NextRequest) {
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.redirect(new URL("/panel/login", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/panel", "/panel/((?!login).*)"] };
