import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, SajuError, computeChart, type SajuInput, type SajuPolicy, type SajuWarning } from "../src/index";
import cases from "./fixtures/korean-text-corpus.cases.json";

/**
 * The Korean sentences of a chart, byte for byte (plan 2026-12-02 R1 and 4.3, golden first): every warning (its fields as
 * they were before 4.3) and every note, for the 100 Korean births of scripts/crosscheck-saju/cases.json at
 * edae331c (the ids that are not AB*, copied into fixtures/korean-text-corpus.cases.json so this test reads only its own
 * file) under each policy profile. Recorded against the code before 4.3 and never re-recorded. A refusal would be
 * recorded as its code and message, but no birth in the corpus is refused under any profile, so no refusal is pinned.
 */

const PROFILES = {
  D: DEFAULT_POLICY,
  DU: { ...DEFAULT_POLICY, jasi: "DAY_CHANGES_AT_23" },
  DL: { ...DEFAULT_POLICY, clock: "LAT" },
  ES: { ...DEFAULT_POLICY, clock: "ERA_STANDARD" },
  FX: { ...DEFAULT_POLICY, clock: "FIXED_127_5" },
  R: { ...DEFAULT_POLICY, clock: "WALL", applyHistoricalDst: false },
} satisfies Record<string, SajuPolicy>;

type Case = Omit<SajuInput, "isLeapMonth"> & { id: string; isLeapMonth?: boolean };

/** A warning's fields as they were before plan 4.3, in that order; a field added later is left out. */
const before = ({ code, message, window, dayPillar, pillars }: SajuWarning) => ({
  code, message, ...(window ? { window } : {}), ...(dayPillar !== undefined ? { dayPillar } : {}), ...(pillars ? { pillars } : {}),
});

function korean(input: SajuInput, policy: SajuPolicy): unknown {
  try {
    const chart = computeChart(input, policy);
    return { warnings: chart.warnings.map(before), notes: chart.notes };
  } catch (e) {
    if (!(e instanceof SajuError)) throw e;
    return { error: { code: e.code, message: e.message } };
  }
}

describe("Korean warnings and notes over the cases.json corpus (golden)", () => {
  it("are unchanged for every birth and profile", async () => {
    const corpus = cases as Case[];
    expect(corpus).toHaveLength(100);
    const lines: string[] = [];
    for (const k of corpus) {
      const input: SajuInput = {
        calendar: k.calendar, year: k.year, month: k.month, day: k.day, time: k.time, gender: k.gender, place: k.place,
        ...(k.calendar === "lunar" ? { isLeapMonth: k.isLeapMonth ?? false } : {}),
      };
      for (const [name, policy] of Object.entries(PROFILES)) lines.push(`${JSON.stringify(`${k.id} ${name}`)}: ${JSON.stringify(korean(input, policy))}`);
    }
    await expect(`{\n${lines.join(",\n")}\n}\n`).toMatchFileSnapshot("./__goldens__/saju-korean-text.json");
  });
});
