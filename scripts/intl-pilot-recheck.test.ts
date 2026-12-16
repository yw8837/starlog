// English pilot re-check, offline (plan 2026-12-07 task 6.10). No API call, no key used: reads the five saved first drafts of
// content/eval/intl/runs/<run>/ (default both pilots, 2026-12-14 and 2026-12-15, or INTL_RUN=<folder>[,<folder>]) and runs on each the validator the pilot used
// (intlSmoke.eval.ts buildPilotItems, whose tasks are captured with a provider that throws before anything is sent). Prints each
// product's pass or fail and the findings left. Never in `pnpm test` (it reads content/eval): run it alone with
//   STARLOG_AI=mock ANTHROPIC_API_KEY= pnpm exec vitest run -c vitest.smoke.config.ts scripts/intl-pilot-recheck.test.ts
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { softWarrantsRegenerationIntl } from "@/lib/ai/generateIntl";
import { INTL_PILOT_PRODUCTS, buildPilotItems, type EvalItem } from "@/lib/ai/intlSmoke.eval";
import { isSoftViolation } from "@/lib/ai/style";

const RUNS = (process.env.INTL_RUN?.trim() || "2026-12-14-173147,2026-12-15-005829").split(",").map((r) => r.trim()).filter(Boolean);
/** The pilot's item files, by product (intl-eval.test.ts names them `<n>-<product>.json`). */
const FILES = INTL_PILOT_PRODUCTS.map((product, i) => [product, `${i + 1}-${product}.json`] as const);

describe.each(RUNS)("English pilot re-check (runs/%s), offline", (RUN) => {
  const RUN_DIR = fileURLToPath(new URL(`../content/eval/intl/runs/${RUN}/`, import.meta.url));
  let items: EvalItem[] = [];
  beforeAll(async () => {
    process.env.NEXT_PUBLIC_SAJU_ABROAD = "1";
    items = await buildPilotItems();
  });

  for (const [product, file] of FILES) {
    it(`${product}: no hard finding on the saved first draft`, () => {
      const saved = JSON.parse(readFileSync(`${RUN_DIR}${file}`, "utf8")) as { product: string; output: unknown };
      expect(saved.product).toBe(product);
      const item = items.find((x) => x.product === product);
      if (!item || saved.output === null) throw new Error(`${product}: no item or no saved output`);
      const found = item.validate(saved.output);
      const hard = found.filter((v) => !isSoftViolation(v));
      const soft = found.filter(isSoftViolation);
      const regenerate = hard.length > 0 || softWarrantsRegenerationIntl(found);
      console.log([`${RUN} ${product}: ${hard.length ? "fail" : "pass"}${regenerate ? ", the app would regenerate" : ""}`, ...hard.map((v) => `  hard: ${v}`), ...soft.map((v) => `  soft: ${v}`)].join("\n"));
      expect(hard).toEqual([]);
    });
  }
});
