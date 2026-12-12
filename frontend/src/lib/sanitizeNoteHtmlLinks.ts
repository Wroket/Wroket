/**
 * Restrict note HTML &lt;a href&gt; to http(s)/mailto (TextZone fallback path).
 * Does not add autolink — TipTap/StarterKit handles that on the collab path.
 * Applies link-chip decoration for http(s) links.
 */
import { decorateLinkChipElement } from "@/lib/linkChipLabel";

const SAFE_HREF = /^(https?:|mailto:)/i;

export function sanitizeNoteHtmlLinks(html: string): string {
  if (!html || !html.includes("<a")) return html;
  if (typeof document === "undefined") return html;
  try {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    tpl.content.querySelectorAll("a").forEach((a) => {
      const href = a.getAttribute("href")?.trim() ?? "";
      if (!SAFE_HREF.test(href)) {
        a.removeAttribute("href");
        a.removeAttribute("target");
        a.removeAttribute("rel");
        a.classList.remove("note-link-chip");
        a.style.removeProperty("--link-favicon");
      } else {
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");
        if (/^https?:/i.test(href)) decorateLinkChipElement(a);
      }
    });
    return tpl.innerHTML;
  } catch {
    return html;
  }
}
