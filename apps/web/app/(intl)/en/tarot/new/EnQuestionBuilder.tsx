"use client";

import Link from "next/link";
import { topicLabel, whenLabel, type When, type Who } from "@starlog/core";
import { Button } from "@/components/ui/Button";
import { EnChip as Chip } from "@/components/ui/Chip.en";
import type tarotCopy from "@/lib/i18n/messages/en/tarot.json";
import { EMPTY_FLOW, NOTE_MAX, WHO_IDS, conditionsFor, findTopic, questionOf, topicsFor, updateFlow, useEnTarotFlow, whensFor, type EnTarotFlow } from "../enTarotFlow";
import f from "../flow.module.css";

export interface EnQuestionBuilderProps {
  copy: Pick<typeof tarotCopy, "new" | "who">;
  links: { home: string; draw: string };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Step 1 of the English tarot reading (plan 2026-12-07 task 8.2): the Korean builder's who × what × when from the catalog in
 * English, then the topic's situation chips and a note on the same screen (the Korean flow asks those on a step of its own).
 * No typed who, topic or period: the English route refuses a typed topic. Any change drops cards dealt for an earlier question.
 */
export function EnQuestionBuilder({ copy, links }: EnQuestionBuilderProps) {
  const flow = useEnTarotFlow() ?? EMPTY_FLOW;
  const topic = findTopic(flow.who, flow.topicId);
  const question = questionOf(flow);
  const t = copy.new;

  const update = (change: (prev: EnTarotFlow) => EnTarotFlow) =>
    updateFlow((prev) => {
      const { draw: _draw, opened: _opened, ...rest } = change(prev);
      return rest;
    });

  const pickWho = (who: Who) => update((prev) => (prev.who === who ? prev : { ...prev, who, topicId: undefined, conditions: {} }));
  const pickTopic = (topicId: string) =>
    update((prev) => {
      if (prev.topicId === topicId) return { ...prev, topicId: undefined, conditions: {} };
      const next = findTopic(prev.who, topicId);
      const when = prev.when && whensFor(next).includes(prev.when) ? prev.when : undefined;
      return { ...prev, topicId, when, conditions: {} };
    });
  const pickWhen = (when: When) => update((prev) => ({ ...prev, when: prev.when === when ? undefined : when }));
  const pickCondition = (id: string, value: string) =>
    update((prev) => {
      const { [id]: current, ...others } = prev.conditions;
      return { ...prev, conditions: current === value ? others : { ...others, [id]: value } };
    });

  return (
    <div className={f.screen}>
      <header className={f.top}>
        <Link href={links.home} className={f.back}>
          {t.back}
        </Link>
        <span>{t.step}</span>
      </header>

      <div className={f.intro}>
        <h1 className={f.title}>{t.title}</h1>
      </div>

      <div className={f.sentence} aria-live="polite">
        {question ? <p className={f.sentenceText}>{question}</p> : <p className={f.placeholder}>{t.placeholder}</p>}
      </div>

      <section className={f.group} aria-labelledby="en-who-label">
        <h2 id="en-who-label" className={f.groupLabel}>
          {t.whoLabel}
        </h2>
        <div className={f.chips}>
          {WHO_IDS.map((who) => (
            <Chip key={who} selected={flow.who === who} onClick={() => pickWho(who)}>
              {copy.who[who]}
            </Chip>
          ))}
        </div>
      </section>

      <section className={f.group} aria-labelledby="en-what-label">
        <h2 id="en-what-label" className={f.groupLabel}>
          {t.whatLabel}
        </h2>
        {flow.who ? (
          <div className={f.chips}>
            {topicsFor(flow.who).map((option) => (
              <Chip key={option.id} selected={flow.topicId === option.id} onClick={() => pickTopic(option.id)}>
                {topicLabel("en", flow.who!, option)}
              </Chip>
            ))}
          </div>
        ) : (
          <p className={f.hint}>{t.whatHint}</p>
        )}
      </section>

      <section className={f.group} aria-labelledby="en-when-label">
        <h2 id="en-when-label" className={f.groupLabel}>
          {t.whenLabel}
        </h2>
        <div className={f.chips}>
          {whensFor(topic).map((when) => (
            <Chip key={when} selected={flow.when === when} onClick={() => pickWhen(when)}>
              {capital(whenLabel("en", when))}
            </Chip>
          ))}
        </div>
      </section>

      {flow.who && topic ? (
        <section className={f.group} aria-labelledby="en-situation-label">
          <h2 id="en-situation-label" className={f.groupLabel}>
            {t.situationLabel}
          </h2>
          {conditionsFor(flow.who, topic).map((condition) => (
            <div key={condition.id} role="group" aria-label={condition.label}>
              <p className={f.subLabel}>{condition.label}</p>
              <div className={f.chips}>
                {condition.options.map((option) => (
                  <Chip key={option} selected={flow.conditions[condition.id] === option} onClick={() => pickCondition(condition.id, option)}>
                    {option}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <section className={f.group}>
        <label htmlFor="en-tarot-note" className={f.groupLabel}>
          {t.noteLabel}
        </label>
        <textarea
          id="en-tarot-note"
          className={f.note}
          value={flow.note}
          maxLength={NOTE_MAX}
          placeholder={t.notePlaceholder}
          onChange={(e) => {
            const note = e.target.value.slice(0, NOTE_MAX);
            update((prev) => ({ ...prev, note }));
          }}
        />
      </section>

      <div className={f.footer}>
        <Button block disabled={!question} href={links.draw} trailing="→">
          {t.next}
        </Button>
      </div>
    </div>
  );
}
