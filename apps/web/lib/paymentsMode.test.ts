import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import * as pay from "./pay/mode";
import * as gate from "./paymentsMode";

describe("the payments mode outside lib/pay (review M2: the English sign-in page's 404 gate may not reach lib/pay)", () => {
  it("is the very function lib/pay/mode.ts exports, so its Korean callers run the same code", () => {
    expect(pay.paymentsMode).toBe(gate.paymentsMode);
  });

  it("imports nothing but server-only, so nothing of lib/pay", () => {
    const source = readFileSync(new URL("./paymentsMode.ts", import.meta.url), "utf8");
    expect(ts.preProcessFile(source, true, true).importedFiles.map((ref) => ref.fileName)).toEqual(["server-only"]);
  });
});
