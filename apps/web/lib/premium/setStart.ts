import { premiumPath } from "./products";

/**
 * Where every link to the 2027 신년운세 + 프리미엄 궁합 set goes: 2027 신년운세's input, whose free preview offers the set's
 * checkout (PremiumUnlock). `set=1` lets the input say so in one line (NewYearForm), never user text.
 */
export const SET_START_PARAM = "set";
export const SET_START_HREF = `${premiumPath("newyear-2027")}/new?${SET_START_PARAM}=1`;
