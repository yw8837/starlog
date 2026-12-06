import { existsSync, readFileSync } from "node:fs";
import type { Translation, Unit } from "./index";

/**
 * 지금의 한 장's card DB (plan 2026-12-02 Stage T, R3): one unit per card side, `decision:<cardId>.<upright|reversed>`,
 * its Korean the side's three answers, its why (the 1909 picture) and its whyStarlog (the Starlog deck's), one per line
 * (156 units, 780 strings: the English screens show the Starlog deck in English lettering since 2026-12-07, so English
 * needs whyStarlog too). Phase B, as the October plan's Task 35 had it: it gates `en` once /now ships in English
 * (I18N_GATE_B=decision).
 *
 * English: content/kb/decision.en.json (plan 3.4), the Korean file's shape (cards.<id>.<side>.{lean, answers, why, whyStarlog}).
 */

interface Side {
  lean: string;
  answers: string[];
  why: string;
  whyStarlog?: string;
}
type Db = { cards: Record<string, Record<"upright" | "reversed", Side>> };

const root = new URL("../../../", import.meta.url);
const koFile = new URL("content/kb/decision.ko.json", root);
const enFile = new URL("content/kb/decision.en.json", root);
const SIDES = ["upright", "reversed"] as const;

const readDb = (file: URL): Db => JSON.parse(readFileSync(file, "utf8")) as Db;
const lines = (side: Side) => [...side.answers, side.why, ...(side.whyStarlog === undefined ? [] : [side.whyStarlog])].join("\n");

export function decisionUnits(): Unit[] {
  return Object.entries(readDb(koFile).cards).flatMap(([cardId, card]) =>
    SIDES.map((side): Unit => ({ id: `decision:${cardId}.${side}`, kind: "decision", ko: lines(card[side]), phase: "B", screen: "/now", lean: card[side].lean })),
  );
}

export function decisionText(unit: Unit): Translation | undefined {
  if (!existsSync(enFile)) return undefined;
  const [cardId = "", side = ""] = unit.id.slice("decision:".length).split(".");
  const found = readDb(enFile).cards?.[cardId]?.[side as (typeof SIDES)[number]];
  if (!found || !Array.isArray(found.answers) || found.answers.length !== 3 || typeof found.why !== "string" || typeof found.whyStarlog !== "string") return undefined;
  return { text: lines(found), lean: found.lean };
}
