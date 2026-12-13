"use client";

import { TOPICS_BY_WHO, topicLabel, topicQuestion, whenLabel, type TopicDef, type When, type Who } from "@starlog/core";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { EnChip as Chip } from "@/components/ui/Chip.en";
import type tarotCopy from "@/lib/i18n/messages/en/tarot.json";
import { NOTE_MAX, WHO_IDS, conditionsFor, whensFor } from "../tarot/enTarotFlow";
import s from "./premium.en.module.css";

/** The server's cap on the question (lib/api/inputs.ts TarotInputBody). */
const QUESTION_MAX = 120;

/** What the English deep tarot reads (lib/premium/inputs.ts DeepTarotBody `input`): a catalog topic, never a typed one. */
export interface EnDeepInput {
  topicId: string;
  whoId: Who;
  whenId: When;
  question: string;
  conditions: Array<{ label: string; value: string }>;
  note?: string;
}

/** The topics the ten-card spread reads for `who`: every catalog topic but the one-card daily one (lib/ai/prompts/tarot.ts resolveTopic). */
export const deepTopicsFor = (who: Who): TopicDef[] => TOPICS_BY_WHO[who].filter((topic) => topic.template !== "daily");

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The English deep tarot's question (plan 2026-12-07, design D1): who × what × when from the catalog in English, the topic's
 * situation chips and a note, as the English three-card builder asks them (app/(intl)/en/tarot/new), with the deep spread's
 * topics (any but the daily one). The English route refuses a typed topic, so there is none. `onDone` gets the request input.
 */
export function EnDeepQuestion({ copy, next, onDone }: { copy: Pick<typeof tarotCopy, "new" | "who">; next: string; onDone: (input: EnDeepInput) => void }) {
  const [who, setWho] = useState<Who | undefined>();
  const [topicId, setTopicId] = useState<string | undefined>();
  const [when, setWhen] = useState<When | undefined>();
  const [conditions, setConditions] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const t = copy.new;
  const topic = who && topicId ? deepTopicsFor(who).find((x) => x.id === topicId) : undefined;
  const question = who && topic && when && whensFor(topic).includes(when) ? topicQuestion("en", who, topic).replace("{when}", whenLabel("en", when)).slice(0, QUESTION_MAX) : null;

  const done = () => {
    if (!question || !who || !topic || !when) return;
    const picked = conditionsFor(who, topic).flatMap((c) => {
      const value = conditions[c.id];
      return value && c.options.includes(value) ? [{ label: c.label, value }] : [];
    });
    const trimmed = note.trim().slice(0, NOTE_MAX);
    onDone({ topicId: topic.id, whoId: who, whenId: when, question, conditions: picked, ...(trimmed ? { note: trimmed } : {}) });
  };

  return (
    <section className={s.card} aria-labelledby="deep-question-title">
      <h2 id="deep-question-title" className={s.sectionTitle}>
        {t.title}
      </h2>
      <p aria-live="polite">{question ?? t.placeholder}</p>

      <div className={s.field} role="group" aria-label={t.whoLabel}>
        <p>{t.whoLabel}</p>
        <div className={s.choices}>
          {WHO_IDS.map((id) => (
            <Chip
              key={id}
              selected={who === id}
              onClick={() => {
                if (who === id) return;
                setWho(id);
                setTopicId(undefined);
                setConditions({});
              }}
            >
              {copy.who[id]}
            </Chip>
          ))}
        </div>
      </div>

      <div className={s.field} role="group" aria-label={t.whatLabel}>
        <p>{t.whatLabel}</p>
        {who ? (
          <div className={s.choices}>
            {deepTopicsFor(who).map((option) => (
              <Chip
                key={option.id}
                selected={topicId === option.id}
                onClick={() => {
                  setConditions({});
                  if (topicId === option.id) return setTopicId(undefined);
                  setTopicId(option.id);
                  if (when && !whensFor(option).includes(when)) setWhen(undefined);
                }}
              >
                {topicLabel("en", who, option)}
              </Chip>
            ))}
          </div>
        ) : (
          <p className={s.note}>{t.whatHint}</p>
        )}
      </div>

      <div className={s.field} role="group" aria-label={t.whenLabel}>
        <p>{t.whenLabel}</p>
        <div className={s.choices}>
          {whensFor(topic).map((id) => (
            <Chip key={id} selected={when === id} onClick={() => setWhen(when === id ? undefined : id)}>
              {capital(whenLabel("en", id))}
            </Chip>
          ))}
        </div>
      </div>

      {who && topic
        ? conditionsFor(who, topic).map((condition) => (
            <div key={condition.id} className={s.field} role="group" aria-label={condition.label}>
              <p>{condition.label}</p>
              <div className={s.choices}>
                {condition.options.map((option) => (
                  <Chip
                    key={option}
                    selected={conditions[condition.id] === option}
                    onClick={() =>
                      setConditions(({ [condition.id]: current, ...others }) => (current === option ? others : { ...others, [condition.id]: option }))
                    }
                  >
                    {option}
                  </Chip>
                ))}
              </div>
            </div>
          ))
        : null}

      <label className={s.field}>
        <span>{t.noteLabel}</span>
        <textarea className={s.input} rows={3} maxLength={NOTE_MAX} value={note} placeholder={t.notePlaceholder} onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))} />
      </label>

      <Button block trailing="→" disabled={!question} onClick={done}>
        {next}
      </Button>
    </section>
  );
}
