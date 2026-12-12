/**
 * TipTap Link mark with chip class + favicon CSS var; shortens raw-URL text to hostname.
 */
import Link from "@tiptap/extension-link";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Node as PmNode } from "@tiptap/pm/model";

import {
  isRawUrlLinkText,
  linkChipFaviconUrl,
  linkChipLabel,
} from "@/lib/linkChipLabel";

const key = new PluginKey("noteLinkChipShorten");

function shortenLinkText(doc: PmNode): { from: number; to: number; text: string }[] {
  const edits: { from: number; to: number; text: string }[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const link = node.marks.find((m) => m.type.name === "link");
    if (!link) return;
    const href = String(link.attrs.href ?? "");
    if (!href || !isRawUrlLinkText(node.text, href)) return;
    const label = linkChipLabel(href);
    if (label && label !== node.text) {
      edits.push({ from: pos, to: pos + node.nodeSize, text: label });
    }
  });
  return edits;
}

export const NoteLinkChip = Link.extend({
  name: "link",
  renderHTML({ HTMLAttributes }) {
    const href = String(HTMLAttributes.href ?? "");
    const fav = linkChipFaviconUrl(href);
    const attrs: Record<string, string> = {
      ...HTMLAttributes,
      class: [HTMLAttributes.class, "note-link-chip"].filter(Boolean).join(" "),
      target: "_blank",
      rel: "noopener noreferrer",
    };
    if (fav) attrs.style = [HTMLAttributes.style, `--link-favicon: url("${fav}")`].filter(Boolean).join("; ");
    return ["a", attrs, 0];
  },
  addProseMirrorPlugins() {
    const parent = this.parent?.() ?? [];
    return [
      ...parent,
      new Plugin({
        key,
        appendTransaction(transactions, _old, state) {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          // Skip remote-looking empty / meta-only updates when possible
          const edits = shortenLinkText(state.doc);
          if (!edits.length) return null;
          let tr = state.tr;
          // Apply from end so positions stay valid
          for (const e of [...edits].reverse()) {
            tr = tr.insertText(e.text, e.from, e.to);
          }
          return tr;
        },
      }),
    ];
  },
}).configure({
  openOnClick: true,
  autolink: true,
  linkOnPaste: true,
  defaultProtocol: "https",
  HTMLAttributes: {
    target: "_blank",
    rel: "noopener noreferrer",
    class: "note-link-chip",
  },
});
