import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/** Snabb första kontroll. Den riktiga görs mot databasen i src/server/session.ts. */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  return NextResponse.redirect(new URL("/logga-in", request.url));
}

export const config = {
  matcher: ["/oversikt/:path*", "/budget/:path*", "/lan/:path*", "/statistik/:path*", "/kalender/:path*", "/vanner/:path*", "/chatt/:path*", "/profil/:path*", "/admin/:path*"],
};
