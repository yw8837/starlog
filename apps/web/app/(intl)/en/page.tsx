import type { Metadata } from "next";
import { MESSAGES } from "@/lib/i18n/messages";

/** The English home: for now the site's name and tagline from its common messages. */
export async function generateMetadata(): Promise<Metadata> {
  const { site } = MESSAGES.en.common;
  return { title: site.name, description: site.tagline };
}

export default function EnHome() {
  const { site } = MESSAGES.en.common;
  return (
    <main>
      <h1>{site.name}</h1>
      <p>{site.tagline}</p>
    </main>
  );
}
