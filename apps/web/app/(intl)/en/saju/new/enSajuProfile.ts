import { sanitizeSajuFormIntl } from "@/lib/birthPlacesIntl";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import type { SajuForm } from "@/lib/sajuForm";
import { createLocalStore } from "@/lib/sessionStore";

/**
 * The birth profile on the English screens (plan 2026-12-02 5.1): the Korean form's key and shape (lib/sajuFlow.ts
 * SAJU_PROFILE_KEY, a SajuForm), so either form starts from what the other saved. Read with sanitizeSajuFormIntl, which
 * keeps a place abroad (with NEXT_PUBLIC_SAJU_ABROAD=1), where the Korean store (sanitizeSajuForm) reads one as nothing
 * saved. The English form saves solar dates only. A screen computes the chart with toSajuInputIntl (lib/birthPlacesIntl.ts),
 * never the Korean toSajuInput, which gives a place abroad no longitude.
 */
export const enSajuProfileStore = createLocalStore<SajuForm>(SAJU_PROFILE_KEY, sanitizeSajuFormIntl);
