// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as notifyRoute } from "@/app/api/notify/route";
import { setTestDb } from "@/lib/db";
import { createTestD1, type TestD1 } from "@/lib/db/testing/sqliteD1";
import api from "@/lib/i18n/messages/en/api.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { EnNotifyForm, resetNotifyBotCheck } from "./NotifyForm.en";

/** The form and the route agree (review fix of 2026-12-07): the exact request the form builds is what the real handler takes. */

/** jsdom tests have no file: import.meta.url (so not lib/db/testing/migrate.ts); vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

/** A test D1 with every migration applied in name order, as lib/db/testing/migrate.ts migratedTestD1 does. */
function migrated(): TestD1 {
  const db = createTestD1();
  const dir = join(WEB, "migrations");
  for (const name of readdirSync(dir).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort()) db.exec(readFileSync(join(dir, name), "utf8"));
  return db;
}

let db: TestD1;
/** The real handler, answering what the form sends as a request from our own page would reach it. */
const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("origin", "http://localhost");
  headers.set("cf-connecting-ip", "198.51.100.7");
  return notifyRoute(new Request(new URL(input, "http://localhost"), { method: init?.method, headers, body: init?.body }));
});

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "1");
  vi.stubEnv("TURNSTILE_SITE_KEY", "");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  resetMemoryLimiter();
  resetNotifyBotCheck();
  db = migrated();
  setTestDb(db);
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  setTestDb(null);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the English launch-notify form against the real POST /api/notify", () => {
  it("sends a body the route takes: one row with the address as stored, the reading, English and the page it was on", async () => {
    render(<EnNotifyForm copy={notify} errors={api} products={[{ id: "match", name: "Compatibility" }]} sourcePath="/en/pricing" />);
    fireEvent.change(screen.getByLabelText(notify.email), { target: { value: " Reader@Example.com " } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "match" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.submit(screen.getByRole("form"));
    expect((await screen.findByRole("status")).textContent).toBe(notify.done);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const response = await fetchMock.mock.results[0]!.value;
    expect(response.status).toBe(200);
    const rows = (await db.prepare("SELECT email, locale, product_id, source_path, unsubscribed_at FROM launch_notify").all()).results;
    expect(rows).toEqual([{ email: "reader@example.com", locale: "en", product_id: "match", source_path: "/en/pricing", unsubscribed_at: null }]);
  });
});
