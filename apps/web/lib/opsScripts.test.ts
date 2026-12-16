import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** scripts/ops (review 2026-10-20): the gate's prerender check and the deploy's count of pending migrations. */
const ops = (name: string) => readFileSync(fileURLToPath(new URL(`../../../scripts/ops/${name}`, import.meta.url)), "utf8");

/** Runs gate3-lite's prerender check in a folder whose build prerendered `routes`: its exit code and its last line. */
function prerenderCheck(routes: string[]): { code: number; out: string } {
  const check = /node -e '([^']+)' > "\$LOG\/prerender\.log"/.exec(ops("gate3-lite.sh"))?.[1];
  if (!check) throw new Error("gate3-lite.sh has no prerender check");
  const dir = mkdtempSync(join(tmpdir(), "gate3-"));
  try {
    mkdirSync(join(dir, ".next"));
    writeFileSync(join(dir, ".next", "prerender-manifest.json"), JSON.stringify({ routes: Object.fromEntries(routes.map((route) => [route, {}])) }));
    try {
      return { code: 0, out: execFileSync(process.execPath, ["-e", check], { cwd: dir, encoding: "utf8" }).trim() };
    } catch (error) {
      const failed = error as { status: number; stdout: string };
      return { code: failed.status, out: String(failed.stdout).trim() };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("scripts/ops/gate3-lite.sh: pages that read a runtime setting are never prerendered", () => {
  const RUNTIME = [
    "/login",
    "/tarot/start",
    ...["deep-tarot", "match", "newyear-2027"].flatMap((slug) => [`/premium/${slug}`, `/premium/${slug}/sample`]),
    // the premium flows and the policies (review 2026-10-20: the policies show the clauses and the notice by the clock)
    "/premium/deep-tarot/result",
    "/premium/match/new",
    "/premium/match/preview",
    "/premium/newyear-2027/new",
    "/premium/newyear-2027/preview",
    "/privacy",
    "/terms",
    "/refund",
  ];

  it("fails a build that prerendered any of them, naming each", () => {
    const result = prerenderCheck(["/", "/guide", ...RUNTIME]);
    expect(result.code).toBe(1);
    expect(result.out.replace(/^prerendered: /, "").split(" ").sort()).toEqual([...RUNTIME].sort());
  });

  it("passes a build that prerendered none of them", () => {
    expect(prerenderCheck(["/", "/guide", "/pricing"])).toEqual({ code: 0, out: "ok" });
  });
});

describe("scripts/ops/gate3-lite.sh: memory before the dev e2e (11/12)", () => {
  // next dev's commit jumps to about 10 GB for a few seconds when the first page loads; with less free it died mid-run.
  it("waits for 12000 MB of free commit right before the pay-flow + @login run, and stops with exit 6 without it", () => {
    const gate = ops("gate3-lite.sh");
    const guard = gate.indexOf("Get-CimInstance Win32_OperatingSystem");
    const pay = gate.indexOf('step "e2e pay-flow + @login');
    const sleep3 = gate.search(/^sleep 3\r?$/m);
    expect(sleep3).toBeGreaterThan(0);
    expect(guard).toBeGreaterThan(sleep3);
    expect(guard).toBeLessThan(pay);
    const block = gate.slice(guard, pay);
    expect(block).toContain("FreePhysicalMemory");
    expect(block).toContain("FreeVirtualMemory");
    expect(block).toMatch(/-ge 12000\b/);
    expect(block).toMatch(/step "STOP: not enough memory for the dev e2e \(commit free [^"]*< 12000\)[^"]*"; exit 6; \}/);
    // exit 6 means this stop only
    expect(gate.match(/\bexit 6\b/g)).toHaveLength(1);
  });

  it("says in the pay step's line when the dev server ran out of memory", () => {
    const line = ops("gate3-lite.sh").split(/\r?\n/).find((l) => l.includes('step "e2e pay-flow + @login exit=$?'));
    expect(line).toContain(`$(grep -q 'memory allocation of' "$LOG/e2e-pay.log" && echo ' (the dev server ran out of memory)')"`);
  });
});

describe("scripts/ops/deploy.sh: the remote D1's pending migrations", () => {
  it("counts every 4-digit migration name, 0010 and later included, and no header", () => {
    const pattern = /grep -cE '([^']+)' "\$LOG\/migrations\.log"/.exec(ops("deploy.sh"))?.[1];
    expect(pattern).toBeTruthy();
    const pending = new RegExp(pattern!);
    const listing = ["┌──────────────────────────┐", "│ Name                     │", "│ 0009_buyer_previews.sql  │", "│ 0010_daily_shares.sql    │", "│ 0123_later.sql           │", "| 1000_much_later.sql |", "No migrations to apply!"];
    expect(listing.filter((line) => pending.test(line))).toEqual(listing.slice(2, 6));
  });
});

describe("scripts/ops/deploy.sh: 주제별 사주 (audit B B01)", () => {
  it("builds with the saju topics on unless TOPICS says otherwise (the production default in lib/config.ts is off)", () => {
    const deploy = ops("deploy.sh");
    expect(deploy).toMatch(/^export NEXT_PUBLIC_SAJU_TOPICS="\$\{TOPICS:-on\}"/m);
    expect(deploy).not.toMatch(/\[ -n "\$\{TOPICS:-\}" \]/);
  });

  it("checks after the deploy that /saju/start answers with the topic list, not the redirect a build without topics gives", () => {
    const check = ops("deploy.sh").split(/\r?\n/).find((line) => line.includes("https://starlog.yeolmaeapps.kr/saju/start"));
    expect(check).toBeTruthy();
    expect(check).toContain("재회운");
  });
});

describe("scripts/ops: the English host (owner decision 2026-12-15, lib/i18n/enHost.ts)", () => {
  /** The EN_HOST pattern a script checks with grep -qE, as a RegExp (the same ERE). */
  const hostPattern = (name: string) => {
    const source = /printf %s "\$EN_HOST" \| grep -qE '([^']+)'/.exec(ops(name))?.[1];
    if (!source) throw new Error(`${name} does not check EN_HOST`);
    return new RegExp(source);
  };

  it("deploy.sh and gate3-lite.sh take a lowercase subdomain only: never the apex, a scheme, a port, a path or capitals", () => {
    for (const name of ["deploy.sh", "gate3-lite.sh"]) {
      const pattern = hostPattern(name);
      for (const ok of ["starlog.studioyeolmae.com", "en.starlog.studioyeolmae.com", "a-b.example.co"]) expect(pattern.test(ok), `${name} ${ok}`).toBe(true);
      for (const bad of ["studioyeolmae.com", "https://starlog.studioyeolmae.com", "starlog.studioyeolmae.com:443", "starlog.studioyeolmae.com/", "Starlog.studioyeolmae.com", "localhost", "127.0.0.1", "", "-x.studioyeolmae.com"]) {
        expect(pattern.test(bad), `${name} ${bad}`).toBe(false);
      }
    }
  });

  it("deploy.sh: the flags come from EN_HOST and EN_ADS only (never a shell export), refuse a Korean host, need English routed, and add no Worker route", () => {
    const deploy = ops("deploy.sh");
    const unset = deploy.split(/\r?\n/).find((line) => line.startsWith("unset STARLOG_AI"));
    expect(unset).toContain("NEXT_PUBLIC_EN_HOST");
    expect(unset).toContain("NEXT_PUBLIC_EN_ADS");
    expect(deploy.match(/export NEXT_PUBLIC_EN_HOST=/g)).toEqual(["export NEXT_PUBLIC_EN_HOST="]);
    expect(deploy).toContain('  export NEXT_PUBLIC_EN_HOST="$EN_HOST"');
    expect(deploy).toContain('case "$EN_HOST" in *yeolmaeapps.kr) step "STOP: EN_HOST is a Korean host');
    expect(deploy).toContain('step "STOP: EN_HOST on a build that routes no English (LOCALES_PREVIEW must name en)"; exit 7');
    expect(deploy).toContain('case "${EN_ADS:-}" in ""|1) ;;');
    expect(deploy).toContain("export NEXT_PUBLIC_EN_ADS=1");
    // the Worker route is added by hand later, never by the deploy
    expect(deploy).not.toMatch(/wrangler[^\n]*(routes|custom_domain)/);
    expect(deploy).not.toMatch(/>\s*wrangler\.jsonc?/);
    // a Worker host in the config outside the Korean ones is the English host: a build without EN_HOST naming it stops,
    // so that host never serves the Korean pages
    expect(deploy).toContain(`step "STOP: $r is a Worker host in the config, but EN_HOST is '${"$"}{EN_HOST:-}' (that host would serve the Korean pages)"; exit 7`);
  });

  it("deploy.sh: checks the English host live (pages, noindex, redirects, guides, robots, sitemap, llms.txt, no AdSense) and keeps the Korean checks", () => {
    const deploy = ops("deploy.sh");
    for (const piece of [
      'step "english host live:',
      "english host noindex header:",
      "https://starlog.yeolmaeapps.kr/en https://starlog.yeolmaeapps.kr/en/now \"$E/en/now\"",
      "never a redirect to yeolmaeapps.kr",
      'grep -c "^Sitemap: $E/sitemap.xml"',
      "english host sitemap urls:",
      "english host llms.txt:",
      "no adsense",
    ]) expect(deploy, piece).toContain(piece);
    // without EN_HOST, the checks as before
    expect(deploy).toContain('elif case ",$(printf %s "${LOCALES_PREVIEW:-}"');
    expect(deploy).toContain('step "english closed live:');
  });

  it("gate3-lite.sh: the Korean comparison mode builds SPLIT_HOSTS=1 first, compares it with SPLIT_HOSTS=1 + EN_HOST, and keeps the last base", () => {
    const gate = ops("gate3-lite.sh");
    expect(gate.split(/\r?\n/).find((line) => line.startsWith("unset STARLOG_INTL_PROVIDER"))).toContain("NEXT_PUBLIC_EN_HOST");
    expect(gate).toContain('NEXT_PUBLIC_SPLIT_HOSTS=1 pnpm build > "$LOG/build-split.log"');
    expect(gate).toContain('export NEXT_PUBLIC_SPLIT_HOSTS=1 NEXT_PUBLIC_EN_HOST="$EN_HOST"');
    expect(gate.indexOf("build-split.log")).toBeLessThan(gate.indexOf('pnpm cf:build > "$LOG/build.log"'));
    expect(gate).toContain('ko-html-diff.mjs "$KO_HTML/split" "$KO_HTML/run"');
    expect(gate).toContain('[ -n "${EN_HOST:-}" ] && { step "english host mode: $KO_HTML/last left as it was"; exit 0; }');
    expect(gate.indexOf("left as it was")).toBeLessThan(gate.indexOf('mv "$KO_HTML/run" "$KO_HTML/last"'));
    // and every probe of the English host
    for (const probe of ["probe_en / 200", "probe_en /now 200", "probe_en /en/now 308", "probe_en /guide/tarot 404", "probe_en /robots.txt 200", "probe_en /sitemap.xml 200", "probe_en /llms.txt 200"]) expect(gate, probe).toContain(probe);
    // wrangler dev answers as the first route whatever the Host header says (2026-12-16): the English host has its own preview
    expect(gate).toContain('npx opennextjs-cloudflare preview --port $EN_PORT --local-upstream "$EN_HOST"');
    expect(gate).not.toContain('-H "Host: $EN_HOST"');
    expect(gate).toContain('probe_url "english /en on the Korean host" "$B/en" 307 "+^location: https://$EN_HOST/?$"');
    expect(gate).toContain('probe_url "english /en/now on the Korean host" "$B/en/now" 307 "+^location: https://$EN_HOST/now$"');
    expect(gate).toContain('[ -z "${EN_HOST:-}" ] && probe /en 200');
    expect(gate.indexOf("stop_previews() {")).toBeLessThan(gate.indexOf("npx opennextjs-cloudflare preview --port ${PREVIEW_PORT:-8787}"));
  });

  it("gate3-lite.sh: without EN_HOST the run is as before (Korean HTML against the last passing run, which this run then replaces)", () => {
    const gate = ops("gate3-lite.sh");
    expect(gate).toContain('elif [ -d "$KO_HTML/last" ]; then (cd ../.. && node scripts/i18n/ko-html-diff.mjs "$KO_HTML/last" "$KO_HTML/run"');
    expect(gate).toContain('rm -rf "$KO_HTML/last" && mv "$KO_HTML/run" "$KO_HTML/last"');
    expect(gate.match(/if \[ -n "\$\{EN_HOST:-\}" \]/g)?.length).toBe(4);
  });
});
