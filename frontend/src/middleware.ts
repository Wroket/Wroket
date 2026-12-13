import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { isAuthenticatedAppPath, isPublicPath } from "@/lib/publicPaths";

const AUTH_COOKIE = "auth_token";
const CANONICAL_HOST = "wroket.com";

/**
 * Hostname from Host header without port (Cloud Run may send `host:port`).
 */
function requestHostname(request: NextRequest): string {
  const raw = request.headers.get("host") ?? request.nextUrl.hostname ?? "";
  return raw.split(":")[0]?.toLowerCase() ?? "";
}

function originFor(request: NextRequest, host: string): string {
  if (host === CANONICAL_HOST || host === `www.${CANONICAL_HOST}`) {
    return `https://${host}`;
  }
  return request.url;
}

/**
 * Server-side guard: unauthenticated users without a session cookie are redirected
 * before the app shell renders (reduces flash of protected content; not a substitute
 * for API authorization).
 *
 * Also canonicalises `www.wroket.com` → `wroket.com` (301) so Google consolidates
 * indexing on the non-www host instead of reporting www URLs as alternates.
 *
 * Important: do not clone `request.nextUrl` for the www redirect — on Cloud Run it
 * keeps the container listen port (8080), which leaks into Location
 * (`https://wroket.com:8080/`) and breaks Googlebot / Search Console.
 */
export function middleware(request: NextRequest) {
  const host = requestHostname(request);
  const { pathname, search } = request.nextUrl;
  const pathWithSearch = pathname + search;
  const origin = originFor(request, host);

  if (host === `www.${CANONICAL_HOST}`) {
    return NextResponse.redirect(new URL(pathWithSearch, `https://${CANONICAL_HOST}`), 301);
  }

  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    const dest = pathname.replace(/^\/portal/, "/share/portal") + search;
    return NextResponse.redirect(new URL(dest, origin), 301);
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  if (isAuthenticatedAppPath(pathname)) {
    const token = request.cookies.get(AUTH_COOKIE)?.value;
    if (!token) {
      const login = new URL("/login", origin);
      login.searchParams.set("redirect", pathWithSearch);
      return NextResponse.redirect(login);
    }
    return NextResponse.next();
  }

  // Unknown path: authentic 404 (do not mask as /login). Status is set here
  // because a catch-all `notFound()` can still surface as 200 in Next dev.
  return new NextResponse(
    `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>404</title></head><body><p>404</p><h1>Page introuvable</h1><p>Cette adresse n’existe pas sur Wroket. Vérifiez le lien ou revenez à l’accueil.</p></body></html>`,
    { status: 404, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

export const config = {
  // Include robots.txt / sitemap.xml / static assets so www requests 301 too.
  // Only skip Next.js internal asset paths (immutable hashed bundles).
  matcher: ["/((?!_next/static|_next/image).*)"],
};
