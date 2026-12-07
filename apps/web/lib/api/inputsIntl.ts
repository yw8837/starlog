import "server-only";
import { z } from "zod";
import { findAnyPlace, intlBirthPlaceOk } from "@/lib/birthPlacesIntl";
import { BirthBody } from "./inputs";

/**
 * English request bodies (plan 2026-12-07 task 5.1, design §7.1). The Korean schemas (./inputs.ts) are not edited: a route's
 * English branch loads this file lazily (`await import`), since a zod refine cannot wait for an import.
 */

/**
 * English limits, for Latin letters: a name (the other person's label; Korean 10 at lib/premium/inputs.ts MatchBody) and a
 * one-line question (the 궁합 concern; Korean 60, same place). A Hangul syllable carries what two to three letters do.
 */
export const EN_NAME_MAX = 30;
export const EN_QUESTION_MAX = 150;

/**
 * BirthBody, with a place abroad as well as every Korean id (lib/birthPlacesIntl.ts findAnyPlace), but a place abroad only
 * where the server computes it (intlBirthPlaceOk, the rule of the English form's sanitizeSajuFormIntl too): births abroad
 * open (NEXT_PUBLIC_SAJU_ABROAD=1) and a solar date. Otherwise the calculation would refuse it later, in Korean. Routes
 * answer a body that fails here with the code BAD_REQUEST alone (./http.ts errorResponse): the issue's message, English
 * anyway, is never sent.
 */
export const BirthBodyIntl = BirthBody.extend({
  placeId: z.string().refine((id) => findAnyPlace(id) !== undefined),
}).refine((birth) => intlBirthPlaceOk(birth.placeId, birth.calendar), { path: ["placeId"], message: "A place abroad takes a solar date, once births abroad are open." });
