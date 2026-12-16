import type { EnTool } from "@/lib/analytics.en";
import { enCommercePages } from "@/lib/enFlags";
import pricing from "@/lib/i18n/messages/en/pricing.json";
import { hrefIn } from "@/lib/i18n/scope";
import { EnPricingLink } from "./EnFunnel";
import s from "./EnPricingCta.module.css";

/**
 * A calm way from an English free result to /en/pricing: one line on what the paid readings are, and the link. Only while the
 * commerce pages are on (NEXT_PUBLIC_EN_COMMERCE_PAGES; /en/pricing is a 404 otherwise), so an English page without them stays
 * as it was. A server component: its copy is English JSON, which no client file may import (lib/i18n/clientImports.test.ts);
 * the link that sends `paid_cta_click` is the client island.
 */
export function EnPricingCta({ tool }: { tool: EnTool }) {
  if (!enCommercePages()) return null;
  return (
    <aside className={s.cta} data-en-pricing-cta={tool}>
      <p className={s.line}>{pricing.toolCta.line}</p>
      <EnPricingLink href={hrefIn("en", "/pricing")} tool={tool} className={s.link}>
        {pricing.toolCta.link} <span aria-hidden="true">→</span>
      </EnPricingLink>
    </aside>
  );
}
