import { NOW_TYPES, NOW_TYPE_SLUGS, PAIR_LINES } from "@/lib/tarotType";
import type { Unit } from "./index";

/**
 * 타로로's nicknames on /now and 둘의 별명 lines (plan 2026-12-02 Stage T): `nowTypes:<slug>` per nickname, its Korean the
 * name and the line, and `nowTypes:pair.<element>.<lean>` per pair line (16 units, 28 strings). Phase B: it gates `en` once
 * /now ships in English.
 *
 * English: no reading yet. The plan puts the English nicknames and pair lines in messages/en/now.json templates (3.3),
 * whose keys that task defines with the Korean `now` namespace; until then these units read as missing.
 */

export function nowTypeUnits(): Unit[] {
  const types = NOW_TYPE_SLUGS.map((slug): Unit => {
    const { name, line } = NOW_TYPES[slug];
    return { id: `nowTypes:${slug}`, kind: "nowTypes", ko: `${name}\n${line}`, phase: "B", screen: "/now" };
  });
  const pairs = (["same", "other"] as const).flatMap((element) =>
    (["same", "other"] as const).map((lean): Unit => ({ id: `nowTypes:pair.${element}.${lean}`, kind: "nowTypes", ko: PAIR_LINES[element][lean], phase: "B", screen: "/now?with=" })),
  );
  return [...types, ...pairs];
}
