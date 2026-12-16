import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// `pnpm ai:smoke`, `pnpm ai:check:saju-topics` and `pnpm ai:eval:intl`: real Claude calls when asked (cost money, need ANTHROPIC_API_KEY). Never part of `pnpm test`.
// scripts/intl-pilot-recheck.test.ts sends nothing: it re-reads a pilot's saved drafts through the validators.
const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const resolveModule = createRequire(import.meta.url).resolve;

export default defineConfig({
  resolve: {
    alias: {
      "@starlog/core/west": fromRoot("./packages/core/src/saju/west.ts"), // before "@starlog/core", which matches its subpaths too
      "@starlog/core": fromRoot("./packages/core/src/index.ts"),
      "@": fromRoot("./apps/web"),
      "@content": fromRoot("./content"),
      "server-only": resolveModule("next/dist/compiled/server-only/empty.js"),
    },
  },
  test: {
    include: ["scripts/ai-smoke.test.ts", "scripts/saju-topics-real.test.ts", "scripts/intl-eval.test.ts", "scripts/intl-pilot-recheck.test.ts"],
    environment: "node",
    // apps/web/.env.local (gitignored) may hold the key; the shell environment wins.
    env: { ...loadEnv("", fromRoot("./apps/web"), ""), ...process.env } as Record<string, string>,
    // SMOKE_RUNS=5 makes ~25 sequential model calls; allow up to an hour.
    testTimeout: 3_600_000,
    silent: false,
  },
});
