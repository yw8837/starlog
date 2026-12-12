import { describe, expect, it } from "vitest";
import { FOLLOW_UP_TTL_MS as REEXPORTED } from "@/app/(intl)/en/chapter/[id]/EnChapterFollowUp";
import { PREMIUM_CHAPTER_TTL_MS } from "@/lib/premium/products";
import { CHAPTER_TOKEN_TTL_MS } from "@/lib/security/chapterToken";
import { FOLLOW_UP_TTL_MS } from "./followupTtl";
import { MATCH_DEVICE_TTL_MS } from "./matchDevice";

/**
 * The English follow-up windows (plan 2026-12-07 task 6.13) restate the server's, since an English page may not import the
 * token or premium modules (lib/i18n/enLinks.test.tsx): a standard chapter's 7 days, a premium one's 30, and a compatibility
 * chapter kept in this browser as long as its token lives.
 */
describe("the English follow-up windows", () => {
  it("are the server's token lifetimes", () => {
    expect(FOLLOW_UP_TTL_MS.standard).toBe(CHAPTER_TOKEN_TTL_MS);
    expect(FOLLOW_UP_TTL_MS.premium).toBe(PREMIUM_CHAPTER_TTL_MS);
    expect(MATCH_DEVICE_TTL_MS).toBe(PREMIUM_CHAPTER_TTL_MS);
    expect(REEXPORTED).toBe(FOLLOW_UP_TTL_MS);
  });
});
