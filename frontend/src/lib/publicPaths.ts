/**
 * Routes that do not require an `auth_token` cookie (keep in sync with `middleware.ts`).
 * Includes `/robots.txt` and `/sitemap.xml` so search engines reach Next's metadata routes
 * instead of being redirected to `/login` (breaks SEO indexing otherwise).
 */
export const PUBLIC_PATHS = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/pricing",
  "/docs",
  "/privacy",
  "/privacy-policy.html",
  "/terms",
  "/agenda-taches",
  "/gestion-taches-equipe",
  "/matrice-eisenhower",
  "/robots.txt",
  "/sitemap.xml",
  "/sw.js",
  "/manifest.webmanifest",
] as const;

/**
 * Authenticated app prefixes. Unknown paths must 404 (not soft-404 via /login).
 */
export const AUTH_APP_PREFIXES = [
  "/dashboard",
  "/todos",
  "/agenda",
  "/notes",
  "/projects",
  "/teams",
  "/okr",
  "/notifications",
  "/extension",
  "/settings",
  "/admin",
  "/archive",
  "/migrate",
] as const;

export function isAuthenticatedAppPath(pathname: string): boolean {
  return AUTH_APP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isPublicPath(pathname: string): boolean {
  if ((PUBLIC_PATHS as readonly string[]).includes(pathname)) return true;
  if (pathname.startsWith("/share/project/")) return true;
  if (pathname.startsWith("/share/portal/")) return true;
  if (pathname.startsWith("/share/task/")) return true;
  if (pathname === "/docs" || pathname.startsWith("/docs/")) return true;
  // Brand assets (email headers, OG, etc.) must load without auth — email clients cannot send cookies.
  if (pathname.startsWith("/brand/")) return true;
  // Static files from /public (OAuth HTML privacy, icons, PWA, fonts) must not redirect to /login.
  if (/\.(?:html?|txt|xml|ico|png|jpe?g|gif|svg|webp|pdf|js|webmanifest|json|woff2?|map)$/i.test(pathname)) {
    return true;
  }
  return false;
}
