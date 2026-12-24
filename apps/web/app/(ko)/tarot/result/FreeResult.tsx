"use client";

import type { FrontDeck } from "@/lib/deck";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ReportReading } from "@/components/report/ReportReading";
import { ErrorPanel } from "@/components/reading/ErrorPanel";
import { SessionRetry } from "@/components/reading/KeptPanel";
import { LoginFirst } from "@/components/reading/LoginFirst";
import { GeneratingState } from "@/components/tarot/GeneratingState";
import { LockedToc } from "@/components/tarot/LockedToc";
import { Paper } from "@/components/tarot/Paper";
import { ReadingLayout } from "@/components/tarot/ReadingLayout";
import { OWN_CARDS_CHIP, SituationSummary } from "@/components/tarot/SituationSummary";
import { SpreadRow, faceUpCard } from "@/components/tarot/SpreadRow";
import { Stepper } from "@/components/tarot/Stepper";
import { UnlockSheet } from "@/components/tarot/UnlockSheet";
import { keptUnknown, loginHref, loginKind, loginMessage, refreshAccount, useAccount, useShown } from "@/lib/account/client";
import { SITE, openingFreeOn } from "@/lib/config";
import { approxCharsText } from "@/lib/pricing";
import { backupFlowForLogin, dropFlowBackup, flowDeck, newResumeNonce, restoreFlowAfterLogin, resultGate, summarizeFlow, tarotInput, useFlowState, withFlags } from "@/lib/flowState";
import { standardProduct } from "@/lib/pay/catalog";
import { checkoutHref, unlockOffer } from "@/lib/pay/offer";
import { ShareResultButton } from "@/components/share/ShareResultButton";
import { createFreeShareLink, knownFreeShareLink, stopFreeShareLink } from "@/lib/share/client";
import type { UnlockMethod } from "@/lib/pay/unlockMethod";
import { commitQuota } from "@/lib/reading/api";
import { CREDIT_CHECKING, creditKept, creditUnknown, describeApiError, type ErrorView } from "@/lib/reading/errors";
import { checklist, progressPlan } from "@/lib/reading/progress";
import { readTeaser, saveTeaser } from "@/lib/reading/teaserCache";
import type { TarotInput, TarotReadingResponse, TarotTeaserData } from "@/lib/reading/types";
import { useGeneration } from "@/lib/reading/useGeneration";
import { TAROT_TIP_CARDS } from "@/lib/reading/waitingTips";
import { countFullReading, markFreeUsedUp, useRemainingFree } from "@/lib/storage/betaUsage";
import { historyFor, listChapters, mergeServerReadings, saveChapter, useChapters } from "@/lib/storage/chapters";
import { LATER_CHECK_DELAYS, OPENING_WINDOW_MS, checkDelivery, heldCredit, type DeliveryCheck, type HeldCredit } from "@/lib/storage/sync";
import s from "./FreeResult.module.css";
import { tarotTocMeta } from "@/lib/reading/tocMeta";
import { isTarotReadingResponse, isTarotTeaser } from "@/lib/reading/validate";

const RETURN_TO = "/tarot/result";
/** 오픈 기념 무료 for a visitor (owner 2026-10-27): the login comes back here and opens it (autoUnlock "opening"). */
const OPENING_RETURN_TO = `${RETURN_TO}?unlock=opening`;
/** A teaser kept from before its share was sealed (2026-10-23) has nothing the server can share. */
const FREE_SHARE_LATER = "이 맛보기는 지금 공유할 수 없어요. 카드를 다시 뽑으면 공유할 수 있어요.";
/** Where the 맛보기 would show, for a visitor (owner 2026-11-04). */
const TEASER_LOGIN_TITLE = "맛보기 풀이는 로그인하고 볼 수 있어요";
/** A question answered with the helplines instead of a reading (lib/crisis.ts active tier) has nothing to share. */
const CARE_SHARE_NONE = "이 질문에는 풀이를 적지 않아서 함께 보낼 내용이 없어요.";
/** Errors after which the server may still have saved the reading (M4). */
const UNSETTLED = new Set(["QUALITY", "UPSTREAM", "NETWORK", "TIMEOUT", "INVALID"]);

/**
 * The reading input with up to 3 recent readings on this device (omitted when there are none) and
 * the card design shown here (or the visitor's own deck, 내 카드로 보기), whose picture the reading quotes.
 */
function withHistory(input: TarotInput, deck: FrontDeck): TarotInput {
  const history = historyFor(listChapters());
  const withDeck = { ...input, deck };
  return history.length > 0 ? { ...withDeck, history } : withDeck;
}

/**
 * Step 3, in one scroll: the question as asked, the three cards the server dealt, the first card
 * read in full and the second cut about halfway (the free teaser, 감질맛), the rest listed, and the unlock. Opening writes the full
 * reading, saves it on this device and goes to it. Sharing sends the site and the card names,
 * never the question or note.
 *
 * The sheet offers what this device may use (lib/pay/offer.ts): 오픈 기념 무료 (one free reading per logged-in account and
 * per device, kept marked on this device: read and keep only; a visitor logs in first and comes back with ?unlock=opening),
 * a login, a purchase, a gift held or paying. `autoUnlock` (?unlock= after checkout or login) opens it once.
 */
export function FreeResult({ instant, autoUnlock = null, loginFlag = null, resume = null }: { instant: boolean; autoUnlock?: UnlockMethod | null; loginFlag?: string | null; resume?: string | null }) {
  const router = useRouter();
  const { flow, setFlow } = useFlowState();
  const chapters = useChapters();
  const remaining = useRemainingFree();
  const gate = flow ? resultGate(flow) : null;
  const summary = gate === "ready" ? summarizeFlow(flow) : null;
  const draw = gate === "ready" ? flow?.draw : undefined;

  // No question yet → the builder; a question without cards dealt for it → the draw. A login that came back in a new tab
  // of this browser takes the draw it left behind first, by its one-time mark (code review 2026-11-04 #9, 2026-11-05).
  useEffect(() => {
    if ((gate === "builder" || gate === "draw") && restoreFlowAfterLogin({ login: loginFlag, resume })) return;
    // Back in the tab that holds its own draw: the copy kept for another tab goes at once (code review 2026-11-05).
    if (gate === "ready" && resume) dropFlowBackup();
    if (gate === "builder") router.replace("/tarot/new");
    else if (gate === "draw") router.replace(withFlags("/tarot/draw", { instant }));
  }, [gate, instant, router, loginFlag, resume]);
  // Once that return is read, its marks (?resume=, ?login=) leave the address, so a shared PC's history keeps none that
  // reads the login again; the login's note stays on screen, read from the props (code review 2026-11-05).
  useEffect(() => {
    if (gate === null || (resume === null && loginFlag === null)) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("resume") && !url.searchParams.has("login")) return;
    url.searchParams.delete("resume");
    url.searchParams.delete("login");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [gate, resume, loginFlag]);

  const input = flow && summary ? tarotInput(flow, summary) : null;
  const teaserKey = draw && input ? `${draw.drawToken}|${JSON.stringify(input)}` : null;
  const positions = draw?.cards.map((card) => card.position) ?? [];

  const teaserGen = useGeneration<TarotTeaserData>();
  const unlockGen = useGeneration<TarotReadingResponse>();
  const [attempt, setAttempt] = useState(0);
  const [fresh, setFresh] = useState<{ key: string; data: TarotTeaserData } | null>(null);
  const account = useAccount();
  // Kept for this tab, shown only with a session (owner 2026-11-05): a visitor's copy stays hidden and the server answers the login.
  const kept = teaserKey ? readTeaser("tarot", teaserKey, isTarotTeaser) : null;
  const { shown: teaser, asks, loggedOut } = useShown(account, fresh?.key === teaserKey ? fresh.data : null, kept);

  // The free teaser, written once per draw and question (kept for this tab, so a reload shows it
  // again). Keyed by what it is written for: the draw and the input are both in the key. A visitor's request is asked too:
  // the server answers the login (owner 2026-11-04) with nothing written, or the care screen first when the words call for
  // it (owner 2026-10-31); the login comes back to this screen with the same flow (this tab's sessionStorage), so the very
  // same draw is read.
  const { run: runTeaser, cancel: cancelTeaser } = teaserGen;
  useEffect(() => {
    if (!teaserKey || !draw || !input || !asks) return;
    const plan = progressPlan("tarot-teaser", { positions: draw.cards.map((card) => card.position) });
    void runTeaser("/api/tarot/teaser", { drawToken: draw.drawToken, input: withHistory(input, flowDeck(flow)) }, plan, isTarotTeaser).then((result) => {
      if (!result?.ok) return;
      saveTeaser("tarot", teaserKey, result.data);
      setFresh({ key: teaserKey, data: result.data });
      if (result.commit) void commitQuota(result.commit);
    });
    return cancelTeaser;
  }, [teaserKey, attempt, runTeaser, cancelTeaser, asks]);

  const openedId = draw?.chapterId && chapters?.some((chapter) => chapter.id === draw.chapterId) ? draw.chapterId : undefined;
  const product = standardProduct("tarot");
  const offer = unlockOffer(account, product, remaining !== undefined && remaining > 0);
  const [method, setMethod] = useState<UnlockMethod>("opening");
  const [creditView, setCreditView] = useState<ErrorView | null>(null);
  // A paid or gift opening not settled yet: "running" while the account is asked, "stalled" once
  // the rounds ran out. Either way the sheet offers nothing to buy or open (no second payment).
  const [check, setCheck] = useState<"running" | "stalled" | null>(null);
  const firstTry = useRef<number | null>(null);
  const checkAbort = useRef<AbortController | null>(null);
  useEffect(() => () => checkAbort.current?.abort(), []);
  const context = method === "paid" ? "paid" : method === "free" ? "gift" : "reading";
  const unlockError = creditView ?? (unlockGen.state.status === "error" ? describeApiError(unlockGen.state.error, context) : null);
  const loginNote = loginMessage(loginFlag);

  // After a failed unlock the result comes back; bring the reason into view and focus it.
  useEffect(() => {
    if (!unlockError) return;
    const reason = document.getElementById("unlock-error");
    reason?.scrollIntoView({ block: "center" });
    reason?.focus({ preventScroll: true });
  }, [unlockError]);

  /** This flow's reading: the same question and the very same cards. */
  const sameFlow = (chapter: unknown) => {
    const c = chapter as { kind?: string; question?: string; cards?: Array<{ cardId: string; orientation: string }> };
    return (
      c.kind === "tarot" &&
      c.question === input?.question &&
      JSON.stringify(c.cards?.map((x) => [x.cardId, x.orientation])) === JSON.stringify(draw?.cards.map((x) => [x.cardId, x.orientation]))
    );
  };

  /** Since when an account reading of this flow counts as this opening's: a try made here, or the longest a reservation lives. */
  const since = (now: number) => Math.min(now - OPENING_WINDOW_MS, firstTry.current ?? now);

  /**
   * M4: find out what happened to a paid or gift opening before saying anything, with nothing to
   * buy or open meanwhile.
   * - "cut": the answer broke off; wait for delivered or kept (the rounds may run out: "stalled");
   * - "refused": NO_CREDIT though the purchase or the gift looked held (an opening still running took
   *   it, or one already delivered spent it); an account that is sure nothing is left then says so;
   * - "recheck": 다시 확인하기 on a reading being opened.
   */
  const settle = async (chosen: "paid" | "free", startedAt: number, held: HeldCredit, after: "cut" | "refused" | "recheck") => {
    checkAbort.current?.abort();
    const controller = new AbortController();
    checkAbort.current = controller;
    const credit = chosen === "paid" ? "paid" : "gift";
    const flow = { startedAt, matches: sameFlow, method: chosen, productId: product.id, held };
    const stopWhenNone = after !== "cut";
    const apply = (result: DeliveryCheck): boolean => {
      if (result.status === "unknown") return false;
      setCheck(null);
      void refreshAccount();
      if (result.status === "delivered") {
        mergeServerReadings([result.reading]);
        // Bound to these cards like a reading opened here, so this draw is never offered for sale again.
        setFlow((prev) => (prev.draw ? { ...prev, draw: { ...prev.draw, chapterId: result.reading.id } } : prev));
        router.push(`/chapter/${result.reading.id}`);
      } else if (result.status === "kept") {
        setCreditView(creditKept(credit));
      } else {
        // Nothing held, nothing being opened: the refreshed offer is the truth.
        setCreditView(after === "refused" ? describeApiError({ code: "NO_CREDIT", status: 402 }, credit) : null);
        if (after === "recheck") unlockGen.reset();
      }
      return true;
    };
    setCheck("running");
    setCreditView(CREDIT_CHECKING);
    if (apply(await checkDelivery(flow, { signal: controller.signal, stopWhenNone }))) return;
    if (controller.signal.aborted) return;
    setCreditView(creditUnknown(credit));
    if (apply(await checkDelivery(flow, { delays: LATER_CHECK_DELAYS, signal: controller.signal, stopWhenNone }))) return;
    if (controller.signal.aborted) return;
    setCheck("stalled");
    void refreshAccount();
  };

  // The full reading's waiting captions and checklist.
  const readingPlan = progressPlan("tarot-reading", { positions });

  const openingLogin = loginHref(withFlags(OPENING_RETURN_TO, { instant }));

  const unlock = async (chosen: UnlockMethod) => {
    if (!draw || !input || !summary) return;
    // 오픈 기념 무료 opens for a logged-in account only (owner 2026-10-27): a visitor logs in first and comes back to open it.
    if (chosen === "opening" && account && !account.user) {
      router.push(openingLogin);
      return;
    }
    setMethod(chosen);
    setCreditView(null);
    setCheck(null);
    checkAbort.current?.abort();
    window.scrollTo(0, 0);
    // the teaser's seal (감질맛): the reading keeps its two cards and reads on from the cut
    const body = {
      drawToken: draw.drawToken, input: withHistory(input, flowDeck(flow)), ...(chosen === "opening" ? {} : { unlock: { method: chosen } }),
      ...(teaser?.seal ? { seal: teaser.seal } : {}),
    };
    const startedAt = Date.now();
    if (chosen === "paid" || chosen === "free") firstTry.current ??= startedAt;
    // What the account held as it started: "kept" later means all of it is back.
    const held = heldCredit(account?.user, product.id);
    const result = await unlockGen.run("/api/tarot/reading", body, readingPlan, isTarotReadingResponse);
    if (!result) return;
    if (!result.ok) {
      const code = result.error.code;
      // Only the device's own free first reading being used; a network's day limit passes at midnight.
      if (code === "BETA_LIMIT" && result.error.scope === "first") markFreeUsedUp();
      // The account took it on another device: the account says so now (openingUsed), and the sheet offers it no more.
      if (code === "BETA_LIMIT" && result.error.scope === "account") void refreshAccount();
      if (code === "LOGIN_REQUIRED") router.push(chosen === "opening" ? openingLogin : loginHref(RETURN_TO));
      if ((chosen === "paid" || chosen === "free") && UNSETTLED.has(code)) void settle(chosen, startedAt, held, "cut");
      else if ((chosen === "paid" || chosen === "free") && code === "NO_CREDIT") void settle(chosen, since(startedAt), held, "refused");
      else if (code === "NO_CREDIT" || code === "PAYMENT_REQUIRED") void refreshAccount();
      return;
    }
    if (chosen === "opening") countFullReading();
    else void refreshAccount();
    const keywords = new Map(teaser?.cards.map((card) => [card.position, card.keyword]));
    // Kept on this device first; only then is the quota cookie set.
    const { chapter } = saveChapter({
      kind: "tarot",
      question: summary.question,
      conditions: summary.conditions,
      note: summary.note.trim(),
      cards: draw.cards.map((card) => {
        const keyword = keywords.get(card.position);
        return keyword ? { ...card, keyword } : card;
      }),
      reading: result.data.reading,
      chapterToken: result.data.chapterToken,
      deck: body.input.deck,
      ...(result.data.readingId ? { serverId: result.data.readingId } : {}),
      ...(chosen === "opening" ? { opening: true as const } : {}),
    });
    setFlow((prev) => (prev.draw ? { ...prev, draw: { ...prev.draw, chapterId: chapter.id } } : prev));
    if (result.commit) void commitQuota(result.commit);
    // Saved in the account: its account id, the address it has on every device (QA-02).
    router.push(`/chapter/${chapter.serverId ?? chapter.id}`);
  };

  // After checkout (?unlock=paid), a gift login (?unlock=free) or a 오픈 기념 무료 login (?unlock=opening): open once, as
  // soon as the teaser and the account are known and the offer matches. Without a draw (the flow was lost on
  // another browser) nothing runs, and the purchase waits in 내 정보.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoUnlock || autoStarted.current || !teaser || account === undefined || openedId) return;
    if (autoUnlock === "paid" && offer.mode !== "open-paid") return;
    if (autoUnlock === "free" && offer.mode !== "gift") return;
    // Logged in, the device's free reading unused, and the sheet offering it (alone, or first).
    const openingOffered = offer.mode === "opening" || ("first" in offer && offer.first === true);
    if (autoUnlock === "opening" && !(account?.user && remaining !== undefined && remaining > 0 && openingOffered)) return;
    autoStarted.current = true;
    router.replace(withFlags(RETURN_TO, { instant }));
    void unlock(autoUnlock);
  });

  /** 다시 확인하기: after the rounds ran out, or on a reading of this kind being opened (another tab, a reload). */
  const recheck = () => {
    const busy = account?.user?.opening.find((item) => item.productId === product.id);
    const chosen = busy ? (busy.currency === "gift" ? "free" : "paid") : method === "free" ? "free" : "paid";
    setMethod(chosen); // the lines and the refund link that follow are about this purchase or the gift
    void settle(chosen, since(Date.now()), heldCredit(account?.user, product.id), check === "stalled" ? "cut" : "recheck");
  };

  const teaserState = teaserGen.state;
  const loginFirst = loggedOut || (!teaser && teaserState.status === "error" && teaserState.error.code === "LOGIN_REQUIRED");
  const teaserError = !teaser && !loginFirst && teaserState.status === "error" ? describeApiError(teaserState.error, "teaser") : null;
  // The login button keeps the draw for a login that comes back in another tab, marked for that trip only; read here, it
  // is not needed any more.
  const [loginTrip] = useState(newResumeNonce);
  useEffect(() => {
    if (teaser) dropFlowBackup();
  }, [teaser]);
  const opening = unlockGen.state.status === "running" || unlockGen.state.status === "done";
  // One live region for the whole screen: progress, then what went wrong.
  const announce =
    unlockGen.state.status === "running"
      ? unlockGen.state.progress.caption
      : unlockError
        ? unlockError.title
        : loginFirst
          ? TEASER_LOGIN_TITLE
          : teaserState.status === "running"
            ? teaserState.progress.caption
            : teaserError
              ? teaserError.title
              : "";

  let content;
  if (!draw || !summary) {
    content = <Stepper step={3} label="카드 풀이" backHref="/" backLabel="홈으로" />;
  } else if (opening) {
    const progress = unlockGen.state.status === "running" ? unlockGen.state.progress : { caption: "다 적었어요", fraction: 1, reached: readingPlan.stages.length };
    content = (
      <GeneratingState
        kind="tarot-reading"
        caption={progress.caption}
        fraction={progress.fraction}
        steps={checklist(readingPlan, progress.reached)}
        tips={TAROT_TIP_CARDS}
        live={false}
      />
    );
  } else {
    const keywords = new Map(teaser?.cards.map((card) => [card.position, card.keyword]));
    const cards = draw.cards.map((card) => faceUpCard({ ...card, keyword: keywords.get(card.position) }));
    content = (
      <>
        <Stepper step={3} label="카드 풀이" backHref="/" backLabel="홈으로" />
        <ReadingLayout
          head={
            <header className={s.head}>
              <h1 className={s.question}>{summary.question}</h1>
              <SituationSummary conditions={flow?.own ? [OWN_CARDS_CHIP, ...summary.conditions] : summary.conditions} note={summary.note} />
              {/* 공유하기 (owner 2026-10-23): the free part only, as the server sealed it; while it is written it says so, and on a
                  question answered with the helplines that there is none (live check 2026-11-01). */}
              <div className={s.share}>
                <ShareResultButton
                  kind="tarot-free"
                  text={`${flow?.own ? "내가 뽑은 카드" : `${SITE.nameKo}에서 뽑은 카드`} · ${cards.map((card) => card.name ?? card.position).join(" · ")}`}
                  create={() => (teaser?.share ? createFreeShareLink(teaser.share) : Promise.resolve({ ok: false as const, message: FREE_SHARE_LATER }))}
                  stop={() => (teaser?.share ? stopFreeShareLink(teaser.share) : Promise.resolve(false))}
                  current={() => (teaser?.share ? knownFreeShareLink(teaser.share) : null)}
                  {...(teaserError?.care
                    ? { unavailable: CARE_SHARE_NONE }
                    : !teaser
                      ? { unavailable: "카드 풀이를 다 적으면 공유할 수 있어요." }
                      : !teaser.share
                        ? { unavailable: FREE_SHARE_LATER }
                        : {})}
                />
              </div>
            </header>
          }
          spread={<SpreadRow size="md" cards={cards} deck={flow?.own} />}
        >
          {teaser ? (
            <>
              <Paper as="article" aria-labelledby="first-card-title">
                <h2 id="first-card-title" className={s.cardHeading}>
                  {teaser.firstCard.heading}
                </h2>
                <p className={s.prose}>{teaser.firstCard.body}</p>
              </Paper>
              {teaser.secondCard ? (
                <Paper as="article" aria-labelledby="second-card-title">
                  <h2 id="second-card-title" className={s.cardHeading}>
                    {teaser.secondCard.heading}
                  </h2>
                  {/* 감질맛: the server sends only this first part; the fade and the "…" are decoration, the words are real text */}
                  <p className={`${s.prose} ${s.cut}`}>
                    {teaser.secondCard.body}
                    <span aria-hidden="true"> …</span>
                  </p>
                  <p className={s.nudge}>이어지는 이야기는 전체 풀이에서 열려요</p>
                </Paper>
              ) : null}
              <ReportReading kind="teaser" />
              {/* The sheet sits below the locked contents: a quiet way down right after the free part (QA-05). */}
              <a href="#unlock-title" className={s.jump}>
                전체 풀이 보러 가기<span aria-hidden="true"> ↓</span>
              </a>
              <LockedToc items={teaser.lockedToc} meta={tarotTocMeta(teaser, approxCharsText(SITE.reading.approxChars.tarot))} />
              <UnlockSheet
                kind="tarot"
                offer={offer}
                remaining={remaining}
                onUnlock={(chosen) => void unlock(chosen)}
                loginHref={loginHref(RETURN_TO)}
                guest={Boolean(account && !account.user)}
                payHref={checkoutHref("tarot", RETURN_TO)}
                owner={account?.owner}
                refundHref={method === "paid" && creditView?.action === "retry" ? "/me#purchases" : undefined}
                error={unlockError ?? (loginNote ? { title: loginNote, action: null } : null)}
                openingUsed={Boolean(account?.user?.openingUsed) && openingFreeOn()}
                signedIn={account?.user ? loginKind(account.user) : undefined}
                redrawHref={withFlags("/tarot/draw", { instant })}
                editHref="/tarot/new"
                openedHref={openedId ? `/chapter/${openedId}` : undefined}
                checking={check !== null}
                onCheck={check === "stalled" || (check === null && offer.mode === "in-progress") ? recheck : undefined}
              />
            </>
          ) : loginFirst ? (
            <LoginFirst
              title={TEASER_LOGIN_TITLE}
              body="고른 카드와 질문은 그대로 있어요. 카카오나 Google로 로그인하면 이 카드로 바로 이어서 읽어 드려요."
              href={loginHref(`${withFlags(RETURN_TO, { instant })}${instant ? "&" : "?"}resume=${loginTrip}`)}
              onGo={() => flow && backupFlowForLogin(flow, loginTrip)}
              action="로그인하고 맛보기 보기"
              note={loginNote}
            />
          ) : keptUnknown(account, kept) ? (
            <SessionRetry />
          ) : teaserError ? (
            <ErrorPanel view={teaserError} onRetry={() => setAttempt((n) => n + 1)} redrawHref={withFlags("/tarot/draw", { instant })} editHref="/tarot/new" />
          ) : (
            <GeneratingState
              kind="tarot-teaser"
              layout="inline"
              caption={teaserState.status === "running" ? teaserState.progress.caption : "카드를 읽고 있어요"}
              fraction={teaserState.status === "running" ? teaserState.progress.fraction : 0}
              live={false}
            />
          )}
        </ReadingLayout>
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
