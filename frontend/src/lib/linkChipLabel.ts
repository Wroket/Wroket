/**
 * Short label for note link chips (hostname + optional truncated path).
 * No Open Graph — display only.
 */

const URLISH = /^(https?:\/\/|www\.)/i;

/**
 * True when visible link text is essentially the raw URL (autolink / paste).
 */
export function isRawUrlLinkText(text: string, href: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (URLISH.test(t)) return true;
  try {
    const normalizedHref = new URL(href).href.replace(/\/$/, "");
    const asUrl = new URL(t.startsWith("http") ? t : `https://${t}`);
    return asUrl.href.replace(/\/$/, "") === normalizedHref;
  } catch {
    return t === href || t === href.replace(/^https?:\/\//i, "");
  }
}

/**
 * Chip label from href: hostname, plus truncated pathname when useful.
 */
export function linkChipLabel(href: string, maxPath = 32): string {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./i, "");
    let path = u.pathname === "/" ? "" : u.pathname;
    if (path.length > maxPath) {
      path = `${path.slice(0, Math.max(8, maxPath - 1))}…`;
    }
    return path ? `${host}${path}` : host;
  } catch {
    return href.slice(0, 48);
  }
}

/**
 * Favicon URL for a link host (Google s2 service).
 */
export function linkChipFaviconUrl(href: string): string | null {
  try {
    const host = new URL(href).hostname;
    if (!host) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
  } catch {
    return null;
  }
}

/**
 * Apply chip attributes (and optional short label) on an HTMLAnchorElement.
 */
export function decorateLinkChipElement(a: HTMLAnchorElement): void {
  const href = a.getAttribute("href")?.trim() ?? "";
  if (!/^https?:/i.test(href)) return;
  a.classList.add("note-link-chip");
  const fav = linkChipFaviconUrl(href);
  if (fav) a.style.setProperty("--link-favicon", `url("${fav}")`);
  const text = a.textContent ?? "";
  if (isRawUrlLinkText(text, href)) {
    const label = linkChipLabel(href);
    if (label && label !== text) a.textContent = label;
  }
}
