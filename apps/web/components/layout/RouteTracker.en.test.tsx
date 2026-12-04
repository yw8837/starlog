// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FLOW_LOGIN_BACKUP_KEY } from "@/lib/flowBackupPrune";
import { forgetRoutes, lastRoute } from "@/lib/lastRoute";
import { SAJU_TEASERS_KEY, saveTeaser } from "@/lib/reading/teaserCache";
import { EnRouteTracker } from "./RouteTracker.en";

const nav = vi.hoisted(() => ({ path: "/en" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path }));

const DAY = 86_400_000;
const teaser = { title: "t", summary: "s", lockedToc: [] };

afterEach(() => {
  cleanup();
  localStorage.clear();
  forgetRoutes();
  nav.path = "/en";
});

describe("EnRouteTracker, the English layout's route tracker (plan 2026-12-02, before Stage 3)", () => {
  it("notes the route on screen when it mounts, and again when the path changes", () => {
    const { rerender } = render(<EnRouteTracker />);
    expect(lastRoute()).toBe("/en");
    nav.path = "/en/now";
    rerender(<EnRouteTracker />);
    expect(lastRoute()).toBe("/en/now");
  });

  it("drops the saju teasers past their time when the app opens (their keys hold birth data), and keeps the others", () => {
    saveTeaser("saju", "a-key-kept", teaser);
    saveTeaser("saju", "a-key-past-its-time", teaser, Date.now() - 40 * DAY);
    expect(localStorage.getItem(SAJU_TEASERS_KEY)).toContain("a-key-past-its-time");
    render(<EnRouteTracker />);
    expect(localStorage.getItem(SAJU_TEASERS_KEY)).not.toContain("a-key-past-its-time");
    expect(localStorage.getItem(SAJU_TEASERS_KEY)).toContain("a-key-kept");
  });

  it("drops them once per page load, as the Korean RouteTracker does: not again on a path change", () => {
    const { rerender } = render(<EnRouteTracker />);
    saveTeaser("saju", "a-key-past-its-time", teaser, Date.now() - 40 * DAY);
    nav.path = "/en/now";
    rerender(<EnRouteTracker />);
    expect(lastRoute()).toBe("/en/now");
    expect(localStorage.getItem(SAJU_TEASERS_KEY)).toContain("a-key-past-its-time");
  });

  it("drops the tarot draw kept for a login once it is over an hour old when the app opens, and keeps a fresh one (privacy policy; lib/flowBackupPrune.ts)", () => {
    localStorage.setItem(FLOW_LOGIN_BACKUP_KEY, JSON.stringify({ flow: {}, savedAt: Date.now() - 61 * 60_000, nonce: "a1" }));
    render(<EnRouteTracker />);
    expect(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY)).toBeNull();
    cleanup();
    const fresh = JSON.stringify({ flow: {}, savedAt: Date.now() - 10 * 60_000, nonce: "a1" });
    localStorage.setItem(FLOW_LOGIN_BACKUP_KEY, fresh);
    render(<EnRouteTracker />);
    expect(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY)).toBe(fresh);
  });

  it("is a client component importing only those three, so nothing from lib/premium (lib/i18n/enLinks.test.tsx walks its imports)", () => {
    // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
    const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
    const source = readFileSync(join(web, "components/layout/RouteTracker.en.tsx"), "utf8");
    expect(source).toMatch(/^\s*["']use client["']/);
    expect([...source.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((m) => m[1])).toEqual(["next/navigation", "react", "@/lib/lastRoute", "@/lib/reading/teaserCache", "@/lib/flowBackupPrune"]);
  });
});
