import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NightSky } from "@/components/sky/NightSky";
import { SITE } from "@/lib/config";
import { CARD_NOTES } from "@/lib/ownCards/notes";
import { NOINDEX } from "@/lib/seo";
import { OwnStage } from "./OwnStage";

export const metadata: Metadata = { title: "내 카드 놓기", robots: NOINDEX };

export default function OwnCardsPage() {
  if (!SITE.features.ownCards) redirect("/tarot/draw");
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className="page-col">
        <OwnStage notes={CARD_NOTES} />
      </main>
    </div>
  );
}
