import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

/** The two locale flags and the English host's two (lib/i18n/locales.ts, lib/i18n/enHost.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined, host = "starlog.studioyeolmae.com", split = "1") {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
  vi.stubEnv("NEXT_PUBLIC_EN_HOST", host);
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", split);
}

describe("/en/llms.txt (the English host's /llms.txt)", () => {
  it("is a plain 404 in a build that does not route English, even with the host flags set", async () => {
    build(undefined, undefined);
    const response = GET();
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not found");
  });

  it("is a 404 without the English host in a build that routes English", () => {
    build("en", undefined, "");
    expect(GET().status).toBe(404);
    build(undefined, "en", "starlog.studioyeolmae.com", "");
    expect(GET().status).toBe(404);
  });

  it("is the English llms.txt with the English host", async () => {
    build("en", undefined);
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect((await response.text()).length).toBeGreaterThan(0);
  });
});
