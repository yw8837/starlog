// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CrisisContacts } from "./CrisisContacts";

/**
 * The Korean helplines byte for byte, as Korean pages render them (plan 2026-12-02 Stage 3.2, golden first): recorded
 * against the code before CrisisContacts took a locale, and never re-recorded. Every prop the Korean screens pass.
 */
afterEach(cleanup);

describe("the Korean CrisisContacts (golden)", () => {
  it("is unchanged in every form", async () => {
    const forms = {
      default: <CrisisContacts />,
      "lead=false": <CrisisContacts lead={false} />,
      urgent: <CrisisContacts urgent />,
      compact: <CrisisContacts compact />,
      "compact urgent className": <CrisisContacts compact urgent className="care" />,
    };
    const parts: string[] = [];
    for (const [name, form] of Object.entries(forms)) {
      parts.push(`<!-- ${name} -->\n${render(form).container.innerHTML}`);
      cleanup();
    }
    await expect(`${parts.join("\n")}\n`).toMatchFileSnapshot("./__goldens__/CrisisContacts.ko.html");
  });
});
