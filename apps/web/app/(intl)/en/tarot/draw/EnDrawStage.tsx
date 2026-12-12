"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { backImage, useDeckPrefs } from "@/lib/deck";
import { apiLine } from "@/lib/i18n/apiLine.en";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type tarotCopy from "@/lib/i18n/messages/en/tarot.json";
import { postJson } from "@/lib/reading/api";
import { parseDraw, questionOf, templateOf, updateFlow, useEnTarotFlow } from "../enTarotFlow";
import f from "../flow.module.css";

export interface EnDrawStageProps {
  copy: (typeof tarotCopy)["draw"];
  errors: typeof apiCopy;
  links: { question: string; result: string };
}

/** Face-down cards on the table (the English /now table's 21); the server shuffles and fixes the cards, the taps only pick places. */
const SPREAD = 21;
const COUNT = 3;

/**
 * Step 2 of the English tarot reading (plan 2026-12-07 task 8.2), app/(ko)/tarot/draw in English: pick three of the face-down
 * cards, POST /api/tarot/draw with the question's spread and the places tapped, keep the dealt cards and their signed token in
 * the flow, then open the result, which shows them face up. A visit without a question is sent back to the builder.
 */
export function EnDrawStage({ copy, errors, links }: EnDrawStageProps) {
  const router = useRouter();
  const { back } = useDeckPrefs();
  const flow = useEnTarotFlow();
  const [picks, setPicks] = useState<number[]>([]);
  const [error, setError] = useState("");
  const question = questionOf(flow);
  const template = templateOf(flow);

  const deal = async (chosen: number[]) => {
    if (!template) return;
    const res = await postJson<{ cards?: unknown; drawToken?: unknown }>("/api/tarot/draw", { templateId: template, picks: chosen });
    const draw = res.ok ? parseDraw({ templateId: template, drawToken: res.data.drawToken, cards: res.data.cards }) : undefined;
    if (!draw) {
      setError(res.ok ? errors.default : apiLine(errors, res.error.code, res.error));
      return;
    }
    updateFlow(({ opened: _opened, ...prev }) => ({ ...prev, draw }));
    router.push(links.result);
  };

  const pick = (index: number) => {
    if (picks.length >= COUNT || picks.includes(index)) return;
    const next = [...picks, index];
    setPicks(next);
    if (next.length === COUNT) void deal(next);
  };

  const again = () => {
    setPicks([]);
    setError("");
  };

  return (
    <div className={f.screen}>
      <header className={f.top}>
        <Link href={links.question} className={f.back}>
          {copy.back}
        </Link>
        <span>{copy.step}</span>
      </header>

      {flow === undefined ? null : !question ? (
        <div className={f.intro}>
          <p>{copy.noQuestion}</p>
          <div className={f.actions}>
            <Button block href={links.question}>
              {copy.toQuestion}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className={f.intro}>
            <h1 className={f.title}>{question}</h1>
          </div>
          <p className={f.status} role="status">
            {picks.length === 0 ? copy.pick : picks.length < COUNT ? copy.picked.replace("{count}", String(picks.length)) : error ? "" : copy.dealing}
          </p>
          <div className={f.table} role="group" aria-label={copy.table}>
            {Array.from({ length: SPREAD }, (_, index) => (
              <button
                key={index}
                type="button"
                className={f.slot}
                data-picked={picks.includes(index) ? "" : undefined}
                aria-pressed={picks.includes(index)}
                aria-label={copy.card.replace("{n}", String(index + 1))}
                disabled={picks.length >= COUNT && !picks.includes(index)}
                onClick={() => pick(index)}
              >
                <img src={backImage(back, "sm")} alt="" width={600} height={1040} draggable={false} />
              </button>
            ))}
          </div>
          {error ? (
            <div className={f.actions}>
              <p role="alert">{error}</p>
              <Button block variant="secondary" onClick={again}>
                {copy.retry}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
