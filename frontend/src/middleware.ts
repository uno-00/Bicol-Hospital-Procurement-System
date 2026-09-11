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
  const url = request.nextUrl.clone();
  url.pathname = destination;
  url.search = "";

  const response = NextResponse.redirect(url);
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
