import { afterEach, describe, expect, it, vi } from "vitest";
import { adsConfig, adsScriptSrc, adsTxt } from "./ads";
import { enAds } from "./enFlags";

const CLIENT = "ca-pub-1234567890123456";

describe("adsConfig", () => {
  it("is off without a publisher id", () => {
    expect(adsConfig({})).toBeNull();
    expect(adsConfig({ ADSENSE_CLIENT: "" })).toBeNull();
  });

  it("rejects malformed publisher ids", () => {
    expect(adsConfig({ ADSENSE_CLIENT: "pub-1234567890123456" })).toBeNull();
    expect(adsConfig({ ADSENSE_CLIENT: "ca-pub-123" })).toBeNull();
    expect(adsConfig({ ADSENSE_CLIENT: `${CLIENT}"><script>` })).toBeNull();
  });

  it("reads the publisher id and the guide slot", () => {
    expect(adsConfig({ ADSENSE_CLIENT: ` ${CLIENT} `, ADSENSE_SLOT_GUIDE: "1234567890" })).toEqual({
      client: CLIENT,
      guideSlot: "1234567890",
    });
  });

  it("drops a malformed slot but keeps the script on", () => {
    expect(adsConfig({ ADSENSE_CLIENT: CLIENT, ADSENSE_SLOT_GUIDE: "abc" })).toEqual({ client: CLIENT, guideSlot: null });
  });
});

describe("ads.txt and script", () => {
  it("writes Google's seller line without the ca- prefix", () => {
    expect(adsTxt(CLIENT)).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
  });

  it("loads the AdSense script for the publisher", () => {
    expect(adsScriptSrc(CLIENT)).toBe(`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`);
  });
});

describe("enAds: AdSense on the English pages (the English guide articles: enAds() ? adsConfig() : null) stays off unless NEXT_PUBLIC_EN_ADS=1", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off by default and for any value but 1", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_ADS", undefined);
    expect(enAds()).toBe(false);
    for (const flag of ["", "0", "true", "yes", " 1"]) {
      vi.stubEnv("NEXT_PUBLIC_EN_ADS", flag);
      expect(enAds(), flag).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_EN_ADS", "1");
    expect(enAds()).toBe(true);
  });

  it("leaves adsConfig (the Korean pages) as it is, whatever the English flag", () => {
    const VALID = { ADSENSE_CLIENT: "ca-pub-1234567890123456", ADSENSE_SLOT_GUIDE: "1234567890" };
    expect(adsConfig({ ...VALID, NEXT_PUBLIC_EN_ADS: "1" })).toEqual(adsConfig(VALID));
    expect(adsConfig({ ...VALID, NEXT_PUBLIC_EN_ADS: "" })).toEqual({ client: VALID.ADSENSE_CLIENT, guideSlot: VALID.ADSENSE_SLOT_GUIDE });
  });
});
