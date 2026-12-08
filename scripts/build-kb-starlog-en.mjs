// Builds apps/web/lib/kb/i18nStarlogEn.generated.json from the `starlog` field of content/kb/i18n/en/<id>.json:
// the Starlog deck's English picture, decided as lib/kb kbForDeck decides the Korean one. Facts are the Korean
// imagery.decks.starlog facts, by id and in order; glosses are the English glosses of the facts that picture shows,
// replaced where `starlog.glosses` rewrites one for it. i18n.generated.json is left as it is (scripts/build-kb-i18n.mjs).
// Fails on a missing card, a missing or extra fact id, a misdescription count that differs from the Korean or a bad regex.
// Stale translations (sourceHash ≠ the Korean Starlog picture now) are listed, not fatal, as in build-kb-i18n.mjs.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cardIds } from "./build-kb-i18n.mjs";
import { hashKo } from "./i18n/ledger.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The Korean a card's Starlog English is made from: the Starlog picture's facts and misdescriptions, in a fixed order. */
export function starlogKoSource(card) {
  const s = card.imagery.decks.starlog;
  return JSON.stringify([s.facts.map((f) => [f.id, f.ko]), s.commonMisdescriptions.map((m) => m.wrong)]);
}

function build() {
  const out = {};
  const missing = [];
  const stale = [];
  let facts = 0;
  let misdescriptions = 0;
  for (const id of cardIds()) {
    const card = JSON.parse(readFileSync(join(root, "content/kb/cards", `${id}.json`), "utf8"));
    const ko = card.imagery.decks?.starlog;
    const en = JSON.parse(readFileSync(join(root, "content/kb/i18n/en", `${id}.json`), "utf8"));
    const s = en.starlog;
    if (!ko || !s) {
      missing.push(`${id}: ${ko ? "no starlog field in content/kb/i18n/en" : "no Korean Starlog picture"}`);
      continue;
    }
    const ids = ko.facts.map((f) => f.id);
    const lost = ids.filter((f) => !s.facts[f]?.trim());
    const extra = [...Object.keys(s.facts), ...Object.keys(s.glosses)].filter((f) => !ids.includes(f));
    if (lost.length) missing.push(`${id}: missing facts ${lost.join(", ")}`);
    if (extra.length) missing.push(`${id}: not Starlog facts ${extra.join(", ")}`);
    if (s.misdescriptions.length !== ko.commonMisdescriptions.length) {
      missing.push(`${id}: ${s.misdescriptions.length} misdescriptions, the Korean has ${ko.commonMisdescriptions.length}`);
    }
    for (const m of s.misdescriptions) {
      try {
        new RegExp(m.regex, "i");
      } catch {
        missing.push(`${id}: bad regex ${m.regex}`);
      }
    }
    const hash = hashKo(starlogKoSource(card));
    if (s.sourceHash !== hash) stale.push(`en/${id} starlog (now ${hash})`);
    const shown = Object.entries(en.glosses).filter(([f]) => ids.includes(f));
    out[id] = {
      facts: ids.map((f) => ({ id: f, text: s.facts[f] })),
      misdescriptions: s.misdescriptions.map(({ wrong, regex }) => ({ wrong, regex })),
      glosses: { ...Object.fromEntries(shown), ...s.glosses },
    };
    facts += ids.length;
    misdescriptions += s.misdescriptions.length;
  }
  if (missing.length) throw new Error(`Starlog English is incomplete:\n${missing.join("\n")}`);
  const json = `${JSON.stringify(out)}\n`;
  writeFileSync(join(root, "apps/web/lib/kb/i18nStarlogEn.generated.json"), json);
  console.log(`kb starlog en: ${Object.keys(out).length} cards, ${facts} facts, ${misdescriptions} misdescriptions, ${(json.length / 1024).toFixed(0)} KiB; ${stale.length} stale`);
  if (stale.length) console.log(stale.join("\n"));
}

// Importing this file (for starlogKoSource) must not rebuild anything.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) build();
