import Link from "next/link";
import { guideLinkTarget, inlineParts } from "@/lib/guideLinks";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import s from "../../../(ko)/guide/GuideBlocks.module.css";

/**
 * An English article's text with its [text](address) links (lib/guideLinks.ts), app/(ko)/guide/GuideText.tsx for English:
 * a guide page stays under /en (hrefIn), an app page links only when its English page is in the scope (lib/i18n/scope.ts),
 * else it shows as its words, and a source site opens in a new tab with rel="noopener". A refused address shows as its words.
 */
export function EnGuideText({ text }: { text: string }) {
  return inlineParts(text).map((part, i) => {
    if (typeof part === "string") return part;
    // An English page written /en/<path> (lib/guide-articles-en): through hrefIn without the prefix, so the English host's
    // rewrite can drop /en; a path outside the English scope, or not a plain page path, shows as its words.
    if (part.url.startsWith("/en/")) {
      const bare = part.url.slice(3);
      const path = bare.split(/[?#]/)[0] ?? "";
      if (!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(path) || !inScope("en", path)) return part.text;
      return (
        <Link key={i} href={hrefIn("en", bare)} prefetch={path.startsWith("/guide/") ? undefined : false} className={s.link}>
          {part.text}
        </Link>
      );
    }
    const target = guideLinkTarget(part.url);
    if (!target) return part.text;
    if (target.kind === "guide") {
      return (
        <Link key={i} href={hrefIn("en", target.path)} className={s.link}>
          {part.text}
        </Link>
      );
    }
    if (target.kind === "app") {
      const bare = target.path.split(/[?#]/)[0] ?? "";
      if (!inScope("en", bare)) return part.text;
      return (
        <Link key={i} href={hrefIn("en", target.path)} prefetch={false} className={s.link}>
          {part.text}
        </Link>
      );
    }
    return (
      <a key={i} href={target.url} target="_blank" rel="noopener" className={s.link}>
        {part.text}
      </a>
    );
  });
}
