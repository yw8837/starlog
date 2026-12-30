/**
 * A question's answers live only while the user moves inside its flow (owner: "새로고침이나 페이지
 * 이동하면 초기화좀"). The tarot flow is 질문 ⇄ 상황 → 카드 뽑기 (and 결과, whose 질문 고치기 leads
 * back), the saju flow 주제 → 입력 ⇄ 명식. The builder, the situation step and the saju form keep the
 * answers only when the route shown just before was another page of the same flow — a link, a
 * push or browser back/forward between them (lib/useFlowVisit.ts, with the route tracker in the
 * root layout); a refresh, a link from elsewhere or back from the home starts clean, and so do
 * answers left alone for 30 minutes. `?new=1` on the links that
 * start a question is dropped from the address on arrival; `?keep=1` asks to keep (tests) and stays.
 * No React here: server components import the hrefs. The saju birth profile is never reset: only
 * the chips and concern.
 */

import type { FrontDeck } from "./deck";

export const NEW_TAROT_HREF = "/tarot/new?new=1";
/**
 * The two entries at their plain addresses, for links from outside the flows: the home, /about and the guide articles'
 * CTA (SEO audit 2026-10-27, LOW: the indexable entry is /tarot/new itself). From there a flow starts clean without
 * `?new=1`, since the route before is no page of the flow, or there is none (another host: useFlowVisit); `?new=1` is
 * for links inside a flow, such as a result's 새로 보기.
 */
export const ENTRY_TAROT_HREF = "/tarot/new";
export const ENTRY_SAJU_HREF = "/saju/start";
/**
 * The same builder for 켈틱 크로스 10장 (P5 심층 타로): the 다리 화면 and 내 정보 start here. `spread=deep` is a
 * display flag like `instant` (never user text); it stays in the address, so a refresh keeps the spread.
 */
export const DEEP_TAROT_HREF = "/tarot/new?new=1&spread=deep";
/** Back into the ten-card builder from inside its flow (the answers stay). */
export const DEEP_BUILDER_HREF = "/tarot/new?spread=deep";
/** 내 카드로 보기 (cards drawn from the visitor's own deck): the public page, and the flow's step that lays them. */
export const MY_CARDS_PATH = "/my-cards";
/** Said before the last button (the table and 내 카드 놓기): the reading asks for a login (owner 2026-11-04). True for everyone, so it asks no session. */
export const LOGIN_AHEAD = "풀이는 로그인하고 무료로 먼저 볼 수 있어요.";

export const OWN_DRAW_PATH = "/tarot/own";
/** `own` in the address, by the deck on the visitor's table: 1 for a Rider-Waite one, starlog for the Starlog cards. */
const OWN_FLAG: Record<FrontDeck, string> = { rws1909: "1", starlog: "starlog" };
/** The deck an address asks for with `own`, if any. */
export const ownDeckAsked = (search: string): FrontDeck | undefined => {
  const asked = new URLSearchParams(search).get("own");
  return (Object.keys(OWN_FLAG) as FrontDeck[]).find((deck) => OWN_FLAG[deck] === asked);
};
/**
 * The builder and the situation step from inside a flow, with its display flags: a refresh there starts clean, and the flags keep
 * it on the ten cards and on the visitor's own deck.
 */
type FlowFlags = { own?: FrontDeck; deep?: boolean };
const flagged = (path: string, { own, deep }: FlowFlags): string => {
  const flags = [own && `own=${OWN_FLAG[own]}`, deep && "spread=deep"].filter(Boolean).join("&");
  return flags ? `${path}?${flags}` : path;
};
export const builderHref = (flags: FlowFlags): string => flagged("/tarot/new", flags);
export const situationHref = (flags: FlowFlags): string => flagged("/tarot/new/situation", flags);
/** The builder for a reading of own cards: `own=1` stays in the address like `spread=deep`, so a refresh keeps it, but only a flow just begun takes it. */
export const OWN_TAROT_HREF = "/tarot/new?new=1&own=1";
/** The same with the Starlog cards on the table: the reading describes their pictures. No link leads here until a paper deck exists (/card draws on the screen). */
export const OWN_STARLOG_HREF = "/tarot/new?new=1&own=starlog";
/** The 다리 화면 (일반 타로 or 켈틱 크로스 10장); only while premium is visible, else it sends on to NEW_TAROT_HREF. */
export const TAROT_BRIDGE_HREF = "/tarot/start";
/** Saju starts at the topic step (owner 2026-10-14); with the topics off it sends on to /saju/new. */
export const NEW_SAJU_HREF = "/saju/start?new=1";
/**
 * 가족·친구 것도 보기 (owner 2026-12-16: "button only: starts a fresh empty form, stores nothing"): `?fresh=1` asks the
 * birth forms (SajuForm, 2027 신년운세, 프리미엄 궁합) to start empty instead of from the saved profile, status chips and
 * the tab's unfinished 궁합 pair (lib/useFreshForm.ts). Opening reads, erases and writes nothing saved; submitting saves
 * as it always does. The topic step carries it on; it stays in the address, like `spread=deep`.
 */
export const FRESH_FORM_PARAM = "fresh";
export const withFreshForm = (href: string): string => `${href}${href.includes("?") ? "&" : "?"}${FRESH_FORM_PARAM}=1`;
/** 가족·친구 것도 보기 at a paid saju / 2027 신년운세 / 프리미엄 궁합 reading's end. Owner decision pending: submitting overwrites the device-saved profile. */
export const CHAPTER_FAMILY_LINK: boolean = false;

export type FlowName = "tarot" | "saju";

/** Answers older than this are a past question, not this one. */
export const FRESH_FOR_MS = 30 * 60 * 1000;

/** True when `savedAt` is missing or more than 30 minutes before `now`. */
export function isStale(savedAt: number | undefined, now = Date.now()): boolean {
  return typeof savedAt !== "number" || now - savedAt > FRESH_FOR_MS;
}

/**
 * True when the address carries `?<name>=1`. The flag is removed from the address bar at once
 * (history entry replaced, Next's state kept), so it counts only for this visit.
 */
export function takeFlag(name: "new"): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(name)) return false;
  url.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  return true;
}
