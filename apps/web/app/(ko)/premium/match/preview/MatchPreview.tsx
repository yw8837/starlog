"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PairCharts } from "@/components/premium/PairCharts";
import { PremiumProgress } from "@/components/premium/PremiumProgress";
import { PremiumUnlock } from "@/components/premium/PremiumUnlock";
import v from "@/components/premium/preview.module.css";
import { ErrorPanel } from "@/components/reading/ErrorPanel";
import { SessionRetry } from "@/components/reading/KeptPanel";
import { LoginFirst } from "@/components/reading/LoginFirst";
import { GeneratingState } from "@/components/tarot/GeneratingState";
import { LockedToc } from "@/components/tarot/LockedToc";
import { ReportReading } from "@/components/report/ReportReading";
import { Paper } from "@/components/tarot/Paper";
import { Stepper } from "@/components/tarot/Stepper";
import s from "@/app/(ko)/tarot/result/FreeResult.module.css";
import { keptUnknown, loginHref, loginMessage, useAccount, useShown } from "@/lib/account/client";
import { withFlags } from "@/lib/flowState";
import { approxCharsText } from "@/lib/pricing";
import { clearPremiumResume, pendingResumeToken, premiumApiPath } from "@/lib/premium/client";
import { clearMatchFlow, matchBody, matchReady, matchesThisFlow, relationLabel, useMatchFlow } from "@/lib/premium/matchFlow";
import { PREMIUM } from "@/lib/premium/products";
import { usePremiumStatus } from "@/lib/premium/status";
import { usePremiumOpen } from "@/lib/premium/useOpen";
import { describeApiError } from "@/lib/reading/errors";
import { premiumProgressPlans, premiumTeaserPlan } from "@/lib/reading/progress";
import { clearPremiumTeaser, readTeaser, saveTeaser } from "@/lib/reading/teaserCache";
import type { MatchPreviewData, MatchReadingData } from "@/lib/reading/types";
import { useGeneration } from "@/lib/reading/useGeneration";
import { isMatchPreview, isMatchReading } from "@/lib/reading/validate";
import { saveChapter } from "@/lib/storage/chapters";
import { giveMatchToken, requestMatchToken } from "@/lib/storage/sync";

const ID = "match";
const PREVIEW_PATH = "/premium/match/preview";
const acceptPreview = (data: unknown): data is { preview: MatchPreviewData } =>
  typeof data === "object" && data !== null && isMatchPreview((data as { preview?: unknown }).preview);

/**
 * 프리미엄 궁합's step 2 of 2 (Task 20; saju only since 2026-10-17): both computed charts side by side, the lines code
 * wrote from them, the free summary, the locked contents and the open panel. Opening writes the two parts and keeps
 * the reading on this device; then the tab forgets the flow and its preview, so the other person's birth lives only
 * sealed in the user's own chapter token (P5 spec §9).
 */
export function MatchPreview({ instant, autoUnlock = false, loginFlag = null }: { instant: boolean; autoUnlock?: boolean; loginFlag?: string | null }) {
  const router = useRouter();
  const { flow } = useMatchFlow();
  const account = useAccount();
  const status = usePremiumStatus();
  const ready = flow ? matchReady(flow) : null;
  // Once the reading is kept the flow is cleared on purpose: the chapter opens, the form is not shown again.
  const left = useRef(false);
  /** The other person's birth leaves this tab (P5 spec §9): the flow, the preview kept for it, the resume token. */
  const forgetPartner = () => {
    left.current = true;
    clearMatchFlow();
    clearPremiumTeaser();
    clearPremiumResume(ID);
  };

  useEffect(() => {
    if (left.current) return;
    if (ready === "form") router.replace("/premium/match/new");
  }, [ready, router]);

  const body = ready === "ready" && flow ? matchBody(flow) : null;
  const teaserKey = body ? `${ID}|${JSON.stringify(body)}` : null;
  const teaserGen = useGeneration<{ preview: MatchPreviewData }>();
  const [attempt, setAttempt] = useState(0);
  const [fresh, setFresh] = useState<{ key: string; data: MatchPreviewData } | null>(null);
  // Kept for this tab, shown only with a session (owner 2026-11-05): a visitor's copy stays hidden and the server answers the login.
  const kept = teaserKey ? readTeaser("premium", teaserKey, isMatchPreview) : null;
  const { shown: preview, asks, loggedOut } = useShown(account, fresh?.key === teaserKey ? fresh.data : null, kept);

  // The free preview once per answers (kept for this tab), through the browser check like the free teasers.
  const { run: runTeaser, cancel: cancelTeaser } = teaserGen;
  useEffect(() => {
    if (!teaserKey || !body || !asks) return;
    void runTeaser(premiumApiPath(ID, "teaser"), body, premiumTeaserPlan(ID), acceptPreview).then((result) => {
      if (!result?.ok) return;
      saveTeaser("premium", teaserKey, result.data.preview);
      setFresh({ key: teaserKey, data: result.data.preview });
    });
    return cancelTeaser;
  }, [teaserKey, attempt, runTeaser, cancelTeaser, asks]);

  const plans = premiumProgressPlans(ID);
  // A purchase of it (unopened or being opened) opens when the free preview could not be written: the paid reading needs none.
  const holds = Boolean(account?.user && [...account.user.unused, ...account.user.opening].some((item) => item.productId === ID));
  const teaserFailed = !preview && teaserGen.state.status === "error";
  const opener = usePremiumOpen<MatchReadingData>({
    id: ID,
    input: body,
    plans,
    returnTo: PREVIEW_PATH,
    cleanHref: withFlags(PREVIEW_PATH, { instant }),
    autoOpen: autoUnlock,
    ready: Boolean(preview) || (holds && teaserFailed),
    accept: isMatchReading,
    // This flow's reading, written after it started: the same relation, label, concern and own birth, never the partner's
    // (the account's copy holds no partner, owner 2026-10-16; review 2026-10-20 A4).
    matches: (chapter) => (flow ? matchesThisFlow(chapter, flow) : false),
    save: (done) => {
      const { chapter } = saveChapter({
        kind: ID,
        relation: flow!.relation!,
        relationLabel: relationLabel(flow!.relation!),
        ...(body!.partner.label ? { partnerLabel: body!.partner.label } : {}),
        me: { birth: flow!.me! },
        ...(body!.concern ? { concern: body!.concern } : {}),
        reading: done.reading,
        chapterToken: done.chapterToken,
        ...(done.readingId ? { serverId: done.readingId } : {}),
      });
      // The other person's birth leaves the tab: it lives in the user's own chapter only.
      forgetPartner();
      return chapter.serverId ?? chapter.id;
    },
    // The account's copy (after a cut-off, or 409 opened) holds no token: one is asked again with the tab's input and its
    // resume token (review 2026-10-17 H3), then the birth leaves the tab the same way, resume token too.
    onDelivered: async (readingId) => {
      const resume = body ? pendingResumeToken(ID, body) : null;
      const issued = resume && body ? await requestMatchToken({ readingId, resume, input: body }) : null;
      if (issued && issued !== "refused") giveMatchToken(readingId, issued);
      forgetPartner();
    },
  });

  useEffect(() => {
    if (!opener.error) return;
    const reason = document.getElementById("unlock-error");
    reason?.scrollIntoView({ block: "center" });
    reason?.focus({ preventScroll: true });
  }, [opener.error]);

  const teaserState = teaserGen.state;
  const teaserError = !preview && teaserState.status === "error" ? describeApiError(teaserState.error, "teaser") : null;
  const busy = Boolean(account?.user?.opening.some((item) => item.productId === ID));
  const announce = opener.running
    ? opener.running.progress.caption
    : opener.error
      ? opener.error.title
      : teaserState.status === "running"
        ? teaserState.progress.caption
        : (teaserError?.title ?? "");

  const stepper = <Stepper step={2} total={2} label={PREMIUM[ID].name} backHref="/premium/match/new" backLabel="궁합 정보로" />;
  let content;
  if (!body || !flow?.relation) {
    content = stepper;
  } else if (opener.running) {
    content = <PremiumProgress id={ID} part={opener.running.part} state={opener.running.progress} live={false} />;
  } else {
    const unlock = (
      <PremiumUnlock
        id={ID}
        account={account}
        status={status === null ? null : status?.[ID]}
        setOpen={status?.set?.open === true}
        returnTo={PREVIEW_PATH}
        onOpen={opener.open}
        resumable={opener.resumable}
        error={opener.error}
        refundHref={opener.method === "paid" && opener.error?.action === "retry" ? "/me#purchases" : undefined}
        checking={opener.checking}
        onCheck={opener.stalled || (!opener.checking && busy) ? opener.recheck : undefined}
      />
    );
    content = (
      <>
        {stepper}
        <header className={s.head}>
          <h1 className={s.question}>{`${PREMIUM[ID].name} · ${relationLabel(flow.relation)}`}</h1>
        </header>
        {preview ? (
          <>
            <PairCharts me={preview.charts.me} partner={preview.charts.partner} partnerLabel={body.partner.label} />
            <ul className={v.facts} aria-label="두 사람의 명식에서">
              {preview.facts.map((fact) => (
                <li key={fact} className={v.fact}>
                  {fact}
                </li>
              ))}
            </ul>
            <Paper as="article" aria-labelledby="match-summary-title">
              <h2 id="match-summary-title" className={s.cardHeading}>
                {preview.summary.heading}
              </h2>
              <p className={s.prose}>{preview.summary.body}</p>
            </Paper>
            <ReportReading kind="teaser" />
            <LockedToc
              items={preview.lockedToc}
              meta={`소제목 ${preview.lockedToc.length}개 · ${approxCharsText({ min: PREMIUM[ID].minChars, max: PREMIUM[ID].minChars })}자 이상`}
            />
            {unlock}
          </>
        ) : keptUnknown(account, kept) ? (
          <SessionRetry />
        ) : holds && teaserError ? (
          <>
            {unlock}
          </>
        ) : loggedOut || (teaserError && teaserState.status === "error" && teaserState.error.code === "LOGIN_REQUIRED") ? (
          // The preview needs a login (owner 2026-11-04): the login comes back here with what was entered.
          <LoginFirst
            title="미리보기는 로그인하고 볼 수 있어요"
            body="입력한 정보는 그대로 있어요. 카카오나 Google로 로그인하면 바로 이어서 보여 드려요."
            href={loginHref(PREVIEW_PATH)}
            action="로그인하고 미리보기 보기"
            note={loginMessage(loginFlag)}
          />
        ) : teaserError ? (
          <ErrorPanel view={teaserError} onRetry={() => setAttempt((n) => n + 1)} editHref="/premium/match/new" />
        ) : (
          <>
            <GeneratingState
              mode="saju"
              kind="saju-teaser"
              layout="inline"
              caption={teaserState.status === "running" ? teaserState.progress.caption : "두 사람의 명식을 나란히 놓고 있어요"}
              fraction={teaserState.status === "running" ? teaserState.progress.fraction : 0}
              live={false}
            />
          </>
        )}
      </>
    );
  }

  return (
    <>
      <p className="sr-only" role="status">
        {announce}
      </p>
      {content}
    </>
  );
}
