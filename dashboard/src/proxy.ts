import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Server-side proxy: injects API key into outgoing requests to the
 * FastAPI backend. The key is NEVER exposed to client-side JS because
 * proxy runs on the server only (not bundled into the browser).
 *
 * Environment: QNAI_API_KEY (server-side only, NOT NEXT_PUBLIC).
 * The QNAI_API_KEY and QNA_ADMIN_API_KEY are the admin keys.
 */
export function proxy(request: NextRequest) {
  const apiKey = process.env.QNAI_API_KEY || process.env.QNA_ADMIN_API_KEY;
  const url = request.nextUrl;

  if (url.pathname.startsWith("/api/") && apiKey) {
    const requestHeaders = new Headers(request.headers);
    if (!requestHeaders.has("Authorization")) {
      requestHeaders.set("Authorization", `ApiKey ${apiKey}`);
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
