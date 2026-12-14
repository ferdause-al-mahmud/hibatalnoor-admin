import { NextResponse, type NextRequest } from "next/server";

/**
 * Redirects to a path on this site at the address the browser used. Behind nginx, request.url
 * holds the internal address (http://127.0.0.1:3001), so URLs built from it send people to that
 * port; nginx passes the public host and scheme in the Host and X-Forwarded-Proto headers.
 * The URL must be absolute: Next rejects a relative redirect coming out of the proxy.
 */
export function redirectTo(request: NextRequest, path: string) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? request.nextUrl.protocol.replace(":", "");
  return NextResponse.redirect(new URL(path, host ? `${protocol}://${host}` : request.url));
}
