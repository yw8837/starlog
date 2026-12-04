import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * A Korean page's text in blocks, for the Stage T inventory of pages whose copy is written in JSX (the policies, the grade
 * "how" page): the page rendered to static HTML as a visitor gets it today, cut at the top-level elements of its <article>
 * or <main>, each named by its id or aria-labelledby (else its tag). Lines break where block elements end.
 */
export interface Block {
  anchor: string;
  tag: string;
  text: string;
}

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const TAG = /<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g;
const BLOCK_END = /<\/(?:p|li|h[1-6]|tr|div|caption|dt|dd|summary|header|section|aside|ul|ol|table|details|blockquote)>|<br\s*\/?>/gi;

function textOf(html: string): string {
  return html
    .replace(BLOCK_END, "\n")
    .replace(/<\/t[dh]>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export function pageBlocks(Page: ComponentType, container: "article" | "main"): Block[] {
  const html = renderToStaticMarkup(createElement(Page));
  const open = new RegExp(`<${container}\\b[^>]*>`).exec(html);
  if (!open) throw new Error(`pageBlocks: the page has no <${container}>`);
  const blocks: Block[] = [];
  const seen = new Map<string, number>();
  let depth = 0;
  let start = 0;
  let head = { tag: "", attrs: "" };
  TAG.lastIndex = open.index + open[0].length;
  for (let m = TAG.exec(html); m; m = TAG.exec(html)) {
    const [whole, closing, name = "", attrs = "", selfClosing] = m;
    const tag = name.toLowerCase();
    if (closing) {
      depth--;
      if (depth < 0) break; // the container's own end
      if (depth > 0) continue;
      const text = textOf(html.slice(start, m.index + whole.length));
      if (!text) continue; // an icon link's header, say: nothing to translate
      const named = /\bid="([^"]+)"/.exec(head.attrs)?.[1] ?? /\baria-labelledby="([^"]+)"/.exec(head.attrs)?.[1] ?? head.tag;
      const n = (seen.get(named) ?? 0) + 1;
      seen.set(named, n);
      blocks.push({ anchor: n === 1 ? named : `${named}-${n}`, tag: head.tag, text });
    } else if (!VOID.has(tag) && !selfClosing) {
      if (depth === 0) {
        start = m.index;
        head = { tag, attrs };
      }
      depth++;
    }
  }
  return blocks;
}
