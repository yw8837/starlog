import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routedLocales } from "@/lib/i18n/locales";
import { MESSAGES } from "@/lib/i18n/messages";
import { NOT_FOUND_METADATA } from "@/lib/seo";

/**
 * The English home: for now the site's name and tagline from its common messages. A build that does not route English
 * builds a 404 here, not an English page (next.config.ts also sends /en to the Korean 404 there).
 */
export async function generateMetadata(): Promise<Metadata> {
  if (!routedLocales().includes("en")) return NOT_FOUND_METADATA;
  const { site } = MESSAGES.en.common;
  return { title: site.name, description: site.tagline };
}

export default function EnHome() {
  if (!routedLocales().includes("en")) notFound();
  const { site } = MESSAGES.en.common;
  return (
    <main>
      <h1>{site.name}</h1>
      <p>{site.tagline}</p>
    </main>
  );
}
