-- English paid sales (design docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md 5.2, 5.11; plan 2026-12-07
-- task 2.3): the language a saved reading belongs to. Every reading saved so far is Korean. `readings` is the only readings
-- table (0003 renamed readings_p5 to it). Written and filtered by lib/readings/store.ts from plan task 6.9; until then every
-- row reads 'ko'.
ALTER TABLE readings ADD COLUMN locale TEXT NOT NULL DEFAULT 'ko';
