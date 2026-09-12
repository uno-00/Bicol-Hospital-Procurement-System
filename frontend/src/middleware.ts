import { NextResponse, type NextRequest } from "next/server";
import { safeInternalPath } from "@/config/routes";
import { DEMO_USER_IDS, SESSION_COOKIE_NAME } from "@/mock/session-constants";

/**
 * Demo sign-in over tunnels (ngrok, etc.) when client JavaScript does not load.
 * Visiting /?as=<userId> sets a session cookie and redirects to the app.
 */
export function middleware(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("as");

  if (!userId || !DEMO_USER_IDS.has(userId)) {
    return NextResponse.next();
  }

  const destination = safeInternalPath(request.nextUrl.searchParams.get("next"));
  const origin = request.nextUrl.origin;
  const target = new URL(destination, origin);

  // Second guard: never redirect off this site. A pathname starting with "//" would be sent
  // on as a protocol-relative Location, so it counts as off-site too.
  const onSite = target.origin === origin && !target.pathname.startsWith("//");
  const response = NextResponse.redirect(onSite ? target : new URL("/dashboard", origin));
  response.cookies.set(SESSION_COOKIE_NAME, userId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    sameSite: "lax",
    httpOnly: false,
  });

  return response;
}

export const config = {
  matcher: ["/", "/login"],
};
