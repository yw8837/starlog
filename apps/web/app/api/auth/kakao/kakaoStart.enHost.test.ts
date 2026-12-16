import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as kakaoStart } from "./start/route";

/** The English host (lib/i18n/enHost.ts) signs in with Google only: Kakao's start is a 404 there, and only there. */
const openAccountRoute = vi.hoisted(() => vi.fn(async () => new Response(null, { status: 503 })));
vi.mock("@/lib/account/request", () => ({ openAccountRoute }));

const ENV = ["NEXT_PUBLIC_SPLIT_HOSTS", "NEXT_PUBLIC_EN_HOST", "NEXT_PUBLIC_LOCALES", "NEXT_PUBLIC_LOCALES_PREVIEW"];
beforeEach(() => {
  for (const name of ENV) vi.stubEnv(name, undefined);
  openAccountRoute.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/auth/kakao/start on the English host", () => {
  it("is a 404 on the English host, before any account work", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const res = await kakaoStart(new Request("https://starlog.studioyeolmae.com/api/auth/kakao/start?returnTo=%2Fnow"));
    expect(res.status).toBe(404);
    expect(openAccountRoute).not.toHaveBeenCalled();
  });

  it("goes on as before on starlog in the same build, and on every host with the flag unset", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const starlog = await kakaoStart(new Request("https://starlog.yeolmaeapps.kr/api/auth/kakao/start?returnTo=%2Fnow"));
    expect(starlog.status).toBe(303);
    for (const name of ENV) vi.stubEnv(name, undefined);
    const english = await kakaoStart(new Request("https://starlog.studioyeolmae.com/api/auth/kakao/start?returnTo=%2Fnow"));
    expect(english.status).toBe(303);
    expect(openAccountRoute).toHaveBeenCalledTimes(2);
  });
});
