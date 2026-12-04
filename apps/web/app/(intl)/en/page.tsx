import type { Metadata } from "next";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { MESSAGES } from "@/lib/i18n/messages";

/**
 * The English home: for now the site's name and tagline from its common messages. A build that does not route English
 * builds a 404 here, not an English page (next.config.ts also sends /en to the Korean 404 there).
 */
export async function generateMetadata(): Promise<Metadata> {
  const { site } = MESSAGES.en.common;
  return unroutedEnglishMetadata() ?? { title: site.name, description: site.tagline };
}

export default function EnHome() {
  assertEnglishRouted();
  const { site } = MESSAGES.en.common;
  return (
    <main>
      <h1>{site.name}</h1>
      <p>{site.tagline}</p>
    </main>
  );
}
