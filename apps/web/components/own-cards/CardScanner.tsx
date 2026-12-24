"use client";

import { getCard } from "@starlog/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { fitQuad, visibleCrop, scaleQuad, type Point, type Quad } from "@/lib/ownCards/geometry";
import { isStarlogApp } from "@/lib/inApp";
import { openRecognizer, type FrameTrouble, type Look, type Recognizer } from "@/lib/ownCards/recognizer";
import { steadyCard } from "@/lib/ownCards/steady";
import type { CardNotes, NamedCard } from "@/lib/ownCards/types";
import { ArOverlay } from "./ArOverlay";
import { TarotCard } from "@/components/tarot/TarotCard";
import { CardNoteView } from "./CardNoteView";
import { CardPicker } from "./CardPicker";
import s from "./CardScanner.module.css";

type CardScannerProps = {
  notes: CardNotes;
  onClose: () => void;
  onAccept: (card: NamedCard) => void;
  /** The button that takes the card: "이 자리에 놓기". */
  acceptLabel: string;
  /** Which place the card is for: "지금 마음". */
  position?: string;
  /** "1/3" */
  progress?: string;
  /** Cards lying on the table already. */
  taken?: readonly string[];
};

/** ask: why the camera is wanted, before the browser asks; starting: waiting for it; loading: it is on, and the card index still coming; photo: a picture the visitor chose instead. */
type Mode = "ask" | "starting" | "loading" | "live" | "photo" | "denied" | "none" | "busy" | "failed";

/** The width of the picture handed to the recogniser; the height follows the window's shape. */
const LOOK_WIDTH = 480;
/** The longer side of a photo as it is shown and read. */
const PHOTO_SIDE = 1280;
/** The parts of a photo looked at in turn: all of it, then its middle, for a card taken from far away. */
const PHOTO_PARTS = [1, 0.6, 0.38];
/** At most this many looks a second: enough to follow a hand, and the phone stays cool. */
const LOOK_GAP_MS = 90;
/** The browser's question can be missed or ignored, and then nothing ever answers: say so after this long. */
const WAIT_MS = 8000;
/** Nothing named for this long: say what helps. */
const HELP_MS = 6000;
/** The camera opened once on this visit, so the reason for it is not given again. */
let cameraOpened = false;

const TROUBLE: Record<Exclude<FrameTrouble, null>, string> = {
  dark: "조금 어두워요. 밝은 곳에서 비춰 주세요",
  blurred: "흔들렸어요. 잠깐만 가만히 들어 주세요",
};

const PROBLEM: Partial<Record<Mode, { title: string; body: string }>> = {
  ask: { title: "내 카드를 비춰 볼까요?", body: "라이더 웨이트 그림을 따른 카드를 알아봐요. 그림이 많이 다른 덱은 이름으로 골라 주세요." },
  denied: { title: "카메라가 꺼져 있어요", body: "브라우저 설정에서 이 사이트의 카메라를 허용하면 켜져요. 카메라 없이도 풀이는 똑같이 볼 수 있어요." },
  none: { title: "여기서는 카메라를 쓸 수 없어요", body: "다른 앱 안에서 연 화면이면 크롬이나 사파리로 다시 열어 보세요. 카메라 없이도 풀이는 똑같이 볼 수 있어요." },
  busy: { title: "카메라를 켜지 못했어요", body: "카메라를 쓰는 다른 앱을 닫고 다시 켜 주세요." },
  failed: { title: "카드 알아보기를 불러오지 못했어요", body: "연결을 확인하고 다시 시도하거나, 카드를 직접 골라 주세요." },
};

const APP_PROBLEM = { title: "앱에서는 카드를 직접 골라 주세요", body: "카메라로 비추기는 크롬에서 starlog.yeolmaeapps.kr을 열면 쓸 수 있어요. 풀이는 똑같이 볼 수 있어요." };

function cameraProblem(error: unknown): Mode {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "none";
}

/** The recogniser was let go by the scanner itself (another try, or closed): nothing to tell the visitor. */
const wasLetGo = (error: unknown): boolean => (error as Error | null)?.name === "AbortError";

/**
 * 내 카드로 보기's camera: the visitor points it at one card of their own deck, and the card's name, corners and the things
 * to look at are drawn onto it. The pictures are read on the device and go nowhere. The card is only ever proposed: the
 * visitor takes it, turns it over or names another one. Without a camera, a photo or the list of cards does the same.
 */
export function CardScanner({ notes, onClose, onAccept, acceptLabel, position, progress, taken = [] }: CardScannerProps) {
  // The Android app's own window has neither a camera nor a file chooser (apps/android): cards are named by hand there.
  const [app] = useState(() => typeof navigator !== "undefined" && isStarlogApp(navigator.userAgent));
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const recognizer = useRef<Promise<Recognizer> | null>(null);
  const halt = useRef<AbortController | null>(null);
  const ready = useRef(false);
  const [mode, setMode] = useState<Mode>(cameraOpened ? "starting" : app ? "none" : "ask");
  const [attempt, setAttempt] = useState(0);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [quad, setQuad] = useState<Quad | null>(null);
  // A photo's own size, which its corners are measured in; null while the camera is on.
  const [photo, setPhoto] = useState<{ width: number; height: number } | null>(null);
  const [trouble, setTrouble] = useState<FrameTrouble>(null);
  // The card in the panel: it stays after the phone is lowered, until another one is seen, taken or named.
  const [card, setCard] = useState<NamedCard | null>(null);
  // The camera's own card, whose corners and pins are drawn (one picked from the list is not on the picture).
  const [seen, setSeen] = useState<string | null>(null);
  // Seen on its side: the direction is for the visitor to say, and the card is not taken before that.
  const [lying, setLying] = useState(false);
  // The card the visitor named: the camera follows it, but puts no other in its place until it is taken or let go.
  const [byHand, setByHand] = useState<string | null>(null);
  // What the camera takes that same card for, when it had no name of its own yet: null until it has said so, undefined when there is nothing to learn.
  const misread = useRef<string | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [missed, setMissed] = useState(false);
  // Not sure enough to name: the cards that came nearest, offered as a question.
  const [maybe, setMaybe] = useState<readonly string[]>([]);
  // Waited long for the camera, or long without a card.
  const [slow, setSlow] = useState(false);
  // Cards dealt with while still under the camera (just laid, or read wrongly and corrected): not asked about until another comes.
  const settled = useRef(new Set<string>());
  const [torch, setTorch] = useState<boolean | null>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  // Counts the photos chosen: an older one still being read has nothing to say any more.
  const reading = useRef(0);
  // The visitor said which way up this card lies: the camera no longer changes it.
  const turned = useRef<string | null>(null);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  // The window's size, for the crop the recogniser gets and the overlay drawn on it.
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const watch = new ResizeObserver(() => setBox({ width: node.clientWidth, height: node.clientHeight }));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  // One recogniser for the whole visit to this window; one that failed is let go, so the next try starts another.
  const recognise = useCallback(() => {
    if (recognizer.current) return recognizer.current;
    halt.current = new AbortController();
    const opening = openRecognizer(halt.current.signal);
    recognizer.current = opening;
    ready.current = false;
    opening.then(
      () => {
        if (recognizer.current === opening) ready.current = true;
      },
      () => {
        if (recognizer.current === opening) recognizer.current = null;
      },
    );
    return opening;
  }, []);
  const letGo = useCallback(() => {
    halt.current?.abort();
    recognizer.current = null;
  }, []);
  useEffect(
    () => () => {
      reading.current += 1;
      letGo();
    },
    [letGo],
  );

  // The camera, for as long as the scanner is live.
  const wantsCamera = mode === "starting" || mode === "loading" || mode === "live";
  useEffect(() => {
    if (!wantsCamera) return;
    let stream: MediaStream | null = null;
    let over = false;
    // Out of sight the camera is off.
    let resting = false;
    const rest = () => {
      if (!stream) return;
      resting = true;
      stream.getTracks().forEach((track) => track.stop());
    };
    const again = () => {
      setQuad(null);
      setMode("starting");
      setAttempt((n) => n + 1);
    };
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setMode("none");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch (error) {
        if (!over) setMode(cameraProblem(error));
        return;
      }
      if (over || !video.current) return stream.getTracks().forEach((track) => track.stop());
      cameraOpened = true;
      // It came while the visitor was elsewhere: not kept on behind their back.
      if (document.visibilityState === "hidden") return rest();
      track.current = stream.getVideoTracks()[0] ?? null;
      // Chrome on Android (and newer iOS) says whether the light can be turned on; it stays off until asked for: a coated card glares.
      const can = track.current?.getCapabilities?.() as { torch?: unknown } | undefined;
      setTorch(can?.torch ? false : null);
      // Taken away meanwhile (permission withdrawn, another app): asked for again, which says so if it cannot be had.
      const began = performance.now();
      track.current?.addEventListener("ended", () => {
        if (over || document.visibilityState !== "visible") return;
        if (performance.now() - began < WAIT_MS) setMode("busy"); // it does not last: no use asking over and over
        else again();
      });
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      if (over) return;
      setMode("loading");
      try {
        await recognise();
      } catch (error) {
        if (!over && !wasLetGo(error)) setMode("failed");
        return;
      }
      if (!over) setMode("live");
    };
    void start();
    // Back from another app it is asked for again.
    const away = () => {
      if (document.visibilityState === "hidden") rest();
      else if (resting || stream?.getVideoTracks().some((track) => track.readyState === "ended")) again();
    };
    document.addEventListener("visibilitychange", away);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", away);
      stream?.getTracks().forEach((track) => track.stop());
      track.current = null;
      setTorch(null);
    };
  }, [wantsCamera, attempt, recognise]);

  const show = useCallback((hit: NonNullable<Look["hit"]>) => {
    setMissed(false);
    setMaybe([]);
    setSeen(hit.cardId);
    if (turned.current !== hit.cardId) turned.current = null;
    const said = turned.current !== null;
    setLying(hit.lying && !said);
    setCard((prev) => (prev?.cardId === hit.cardId && said ? prev : { cardId: hit.cardId, orientation: hit.orientation }));
  }, []);

  // The phone's screen stays on while it is pointed at a card.
  useEffect(() => {
    if (mode !== "live") return;
    let lock: { release(): Promise<void> } | undefined;
    let over = false;
    void navigator.wakeLock?.request("screen").then(
      (got) => {
        if (over) void got.release();
        else lock = got;
      },
      () => undefined,
    );
    return () => {
      over = true;
      void lock?.release();
    };
  }, [mode]);

  const waiting = mode === "starting" || mode === "loading";
  const looking = waiting || (mode === "live" && !card);
  useEffect(() => {
    setSlow(false);
    if (!looking) return;
    const timer = setTimeout(() => setSlow(true), waiting ? WAIT_MS : HELP_MS);
    return () => clearTimeout(timer);
  }, [looking, waiting, mode, position, attempt]);

  // Look, wait for the answer, look again; nothing piles up on a slow phone.
  const paused = picking;
  useEffect(() => {
    if (mode !== "live" || paused || box.width === 0) return;
    let over = false;
    const steady = steadyCard<NonNullable<Look["hit"]>>();
    const canvas = document.createElement("canvas");
    canvas.width = LOOK_WIDTH;
    canvas.height = Math.round((LOOK_WIDTH * box.height) / box.width);
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    let named: string | null = null;
    const run = async () => {
      const eye = await recognise();
      if (over) return;
      while (!over && pen) {
        const started = performance.now();
        const source = video.current;
        if (source && source.videoWidth > 0 && document.visibilityState === "visible") {
          const crop = visibleCrop({ width: source.videoWidth, height: source.videoHeight }, box);
          pen.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
          const look = await eye.look(pen.getImageData(0, 0, canvas.width, canvas.height));
          if (over) return;
          const seenNow = steady(look.hit);
          const done = seenNow !== null && (byHand ? byHand !== seenNow.cardId : settled.current.has(seenNow.cardId));
          if (seenNow && !done && !byHand) settled.current.clear();
          if (seenNow && byHand && misread.current === null) misread.current = seenNow.cardId;
          const standing = done ? null : seenNow;
          setTrouble(look.hit ? null : look.trouble);
          if (!look.hit && look.maybe?.length) setMaybe((prev) => (prev.join() === look.maybe!.join() ? prev : look.maybe!));
          setQuad(standing ? scaleQuad(standing.quad, box.width / canvas.width) : null);
          const key = standing ? `${standing.cardId}|${standing.orientation}|${standing.lying}` : null;
          if (standing && key !== named) {
            if (named?.split("|")[0] !== standing.cardId) navigator.vibrate?.(18);
            named = key;
            show(standing);
          } else if (!standing) named = null;
        }
        await new Promise((next) => setTimeout(next, Math.max(16, LOOK_GAP_MS - (performance.now() - started))));
      }
    };
    run().catch((error) => {
      if (over || wasLetGo(error)) return;
      letGo();
      setMode("failed");
    });
    return () => {
      over = true;
    };
  }, [mode, paused, box, byHand, recognise, letGo, show]);

  /** A photo takes the camera's place: drawn whole into the window, then read once. */
  const readPhoto = async (picture: File) => {
    const mine = ++reading.current;
    const old = () => mine !== reading.current;
    misread.current = undefined;
    turned.current = null;
    setByHand(null);
    setLying(false);
    setMode("photo");
    setCard(null);
    setSeen(null);
    setQuad(null);
    setMissed(false);
    setMaybe([]);
    let eye: Recognizer | null = null;
    try {
      const bitmap = await createImageBitmap(picture);
      if (old()) return bitmap.close();
      const canvas = still.current;
      const pen = canvas?.getContext("2d", { willReadFrequently: true });
      if (!canvas || !pen) return;
      const k = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
      const width = (canvas.width = Math.round(bitmap.width * k));
      const height = (canvas.height = Math.round(bitmap.height * k));
      pen.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      setPhoto({ width, height });
      try {
        eye = await recognise();
      } catch (error) {
        // The photo is fine: it is the card index that did not come.
        if (!old() && !wasLetGo(error)) setMode("failed");
        return;
      }
      let hit: Look["hit"] = null;
      for (const part of PHOTO_PARTS) {
        const [w, h] = [Math.round(width * part), Math.round(height * part)];
        const [x, y] = [Math.round((width - w) / 2), Math.round((height - h) / 2)];
        const { hit: found, maybe: close } = await eye.look(pen.getImageData(x, y, w, h));
        if (old()) return;
        if (!found) {
          if (close?.length) setMaybe(close);
          continue;
        }
        hit = { ...found, quad: found.quad.map(([a, b]) => [a + x, b + y]) as unknown as Quad };
        break;
      }
      if (!hit) return setMissed(true);
      setQuad(hit.quad);
      show(hit);
    } catch {
      if (old()) return;
      if (!eye) return setMissed(true); // not a picture this browser can open
      letGo();
      setMode("failed");
    }
  };

  const take = (taking: NamedCard) => {
    reading.current += 1;
    settled.current.add(taking.cardId);
    if (misread.current) settled.current.add(misread.current); // still under the camera: not offered for the next place under its wrong name
    misread.current = undefined;
    turned.current = null;
    setByHand(null);
    setMaybe([]);
    setCard(null);
    setSeen(null);
    setQuad(null);
    if (mode === "photo") setMode(cameraOpened ? "starting" : "ask");
    onAccept(taking);
  };

  /** The visitor's word stands: neither the camera, still on the same card, nor a photo still being read puts its own answer back. */
  const pick = (cardId: string) => {
    reading.current += 1;
    setByHand(cardId);
    if (turned.current) turned.current = cardId; // which way up it lies was said of the card in hand, whatever its name
    if (seen && seen !== cardId) settled.current.add(seen);
    else if (!seen && !byHand && maybe.length > 0) misread.current = null; // with nothing under the camera, what comes next is the next card
    setSeen((prev) => (prev === cardId ? prev : null));
    setMaybe([]);
    setCard((prev) => ({ cardId, orientation: prev?.orientation ?? "upright" }));
  };

  /** Lets the named card go: the camera, still on, says what it sees again. */
  const lookAgain = () => {
    settled.current.clear();
    misread.current = undefined;
    turned.current = null;
    setByHand(null);
    setLying(false);
    setCard(null);
  };

  const light = () => {
    const on = !torch;
    void track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).then(() => setTorch(on), () => setTorch(null));
  };

  const restart = () => {
    // A card index that never came is not waited for again.
    if (!ready.current) letGo();
    reading.current += 1;
    misread.current = undefined;
    turned.current = null;
    setByHand(null);
    setLying(false);
    setCard(null);
    setSeen(null);
    setQuad(null);
    setMissed(false);
    setMaybe([]);
    setMode("starting");
    setAttempt((n) => n + 1);
  };

  const used = card !== null && taken.includes(card.cardId);
  const note = card ? notes[card.cardId] : undefined;
  const name = card ? getCard(card.cardId).names.ko : "";
  const number = card ? (getCard(card.cardId).roman ?? "") : "";
  // Lying on its side it has none yet.
  const side = lying ? null : card?.orientation === "reversed" ? "역방향" : "정방향";
  const onPicture = card !== null && seen === card.cardId;
  const shownQuad = quad && mode === "photo" && photo ? fitQuad(quad, photo, box) : quad;
  const pins: Point[] = [];
  if (onPicture && note) for (const { at } of note.look) if (at) pins.push(at);
  const problem = app ? APP_PROBLEM : PROBLEM[mode];
  const hint =
    mode === "starting"
      ? slow
        ? "카메라를 기다리고 있어요. 허용을 묻는 창이 보이면 '허용'을 눌러 주세요"
        : "카메라를 켜고 있어요"
      : mode === "loading"
        ? slow
          ? "연결이 느린가 봐요. 조금 더 기다리거나 카드를 직접 골라 주세요"
          : "카드 그림을 불러오고 있어요"
        : mode === "photo"
          ? missed || byHand
            ? ""
            : "사진을 보고 있어요"
          : ((trouble && TROUBLE[trouble]) ?? (slow ? "무늬 없는 바닥에 한 장만 놓으면 더 잘 보여요" : taken.length > 0 ? "다음 카드를 틀 안에 맞춰 주세요" : "카드 한 장을 틀 안에 맞춰 주세요"));

  return (
    <dialog ref={dialog} className={s.dialog} aria-labelledby="scanner-title" onClose={(e) => e.target === e.currentTarget && onClose()}>
      <header className={s.bar}>
        <button type="button" className={s.close} onClick={() => dialog.current?.close()} aria-label="카메라 닫기">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h2 id="scanner-title" className={s.title}>
          {position ? `${position} · 카드 비추기` : "내 카드 비추기"}
        </h2>
        <span className={s.progress}>{progress}</span>
      </header>

      <div ref={stage} className={s.stage} data-mode={mode}>
        <video ref={video} className={s.video} playsInline muted aria-hidden="true" />
        <canvas ref={still} className={s.still} aria-hidden="true" />
        {box.width > 0 ? <ArOverlay quad={onPicture ? shownQuad : null} width={box.width} height={box.height} pins={pins} title={[`${number} ${name}`.trim(), side].filter(Boolean).join(" · ")} detail={note ? `웨이트 원전 ${note.page}쪽` : undefined} /> : null}
        {mode === "live" && !quad ? <span className={s.frame} aria-hidden="true" /> : null}
        {problem ? (
          <div className={s.problem}>
            <p className={s.problemTitle}>{problem.title}</p>
            <p>{problem.body}</p>
          </div>
        ) : !quad && hint ? (
          <p className={s.hint}>{hint}</p>
        ) : null}
        {torch !== null ? (
          <button type="button" className={s.light} aria-pressed={torch} onClick={light}>
            손전등
          </button>
        ) : null}
      </div>

      <p className="sr-only" role="status">
        {problem ? problem.title : missed ? "사진에서 카드를 알아보지 못했어요" : card ? (side ? `${name}, ${side}으로 보여요` : `${name}, 옆으로 누워 있어요. 방향을 골라 주세요`) : hint}
      </p>

      <div className={s.panel}>
        {card && note ? (
          <>
            <p className={s.ask}>{used ? "다른 자리에 이미 놓은 카드예요" : lying ? "카드가 옆으로 누워 있어요. 방향을 골라 주세요" : !onPicture ? "고른 카드" : "이 카드가 맞나요? 원판 그림과 견주어 보세요"}</p>
            <div className={s.record}>
              <TarotCard cardId={card.cardId} orientation={lying ? "upright" : card.orientation} faceUp size="sm" deck="rws1909" className={s.plate} />
              <div>
                <p className={s.name}>
                  {name}
                  <span lang="en">{[number, getCard(card.cardId).names.en].filter(Boolean).join(" · ")}</span>
                </p>
                <p className={s.origin}>1909년 원판 그림</p>
              </div>
            </div>
            <Segmented
              label="카드 방향"
              value={lying ? null : card.orientation}
              onChange={(orientation) => {
                turned.current = card.cardId;
                setLying(false);
                setCard({ ...card, orientation });
              }}
              options={[
                { value: "upright", label: "정방향" },
                { value: "reversed", label: "역방향" },
              ]}
            />
            <div className={s.actions}>
              <Button block disabled={used || lying} onClick={() => take(card)}>
                {acceptLabel}
              </Button>
              <div className={s.others}>
                <Button variant="ghost" size="md" onClick={() => setPicking(true)}>
                  다른 카드예요
                </Button>
                {mode === "photo" || (byHand && mode === "live") ? (
                  <Button variant="ghost" size="md" onClick={mode === "live" ? lookAgain : restart}>
                    카메라로 비추기
                  </Button>
                ) : null}
              </div>
            </div>
            <CardNoteView orientation={lying ? null : card.orientation} note={note} numbered={pins.length > 0} />
          </>
        ) : (
          <>
            {missed ? (
              <div className={s.missed}>
                <p className={s.name}>사진에서 카드를 알아보지 못했어요</p>
                <p>카드 한 장이 크게, 네 모서리가 다 보이게 찍으면 잘 읽혀요. 그림이 다른 덱이면 이름으로 골라 주세요.</p>
              </div>
            ) : null}
            {maybe.length > 0 && (missed || slow) ? (
              <div className={s.maybe}>
                <p>확실하지 않아요. 혹시 이 중에 있나요?</p>
                <div className={s.near}>
                  {maybe.map((cardId) => (
                    <button key={cardId} type="button" className={s.nearCard} onClick={() => pick(cardId)}>
                      <TarotCard cardId={cardId} faceUp size="sm" deck="rws1909" imageSizes="84px" alt="" className={s.nearFace} />
                      {getCard(cardId).names.ko}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {mode === "ask" ? (
              <Button block onClick={restart}>
                카메라 켜기
              </Button>
            ) : app ? null : mode !== "live" && (!waiting || slow) ? (
              <Button block onClick={restart}>
                {mode === "photo" ? "카메라로 비추기" : "카메라 다시 켜기"}
              </Button>
            ) : null}
            <div className={s.others}>
              {app ? null : (
                <Button variant="secondary" size="md" onClick={() => file.current?.click()}>
                  사진으로 넣기
                </Button>
              )}
              <Button variant="secondary" size="md" onClick={() => setPicking(true)}>
                직접 고르기
              </Button>
            </div>
            <p className={s.privacy}>영상과 사진은 이 기기 안에서만 확인하고, 저장하거나 보내지 않아요.</p>
          </>
        )}
      </div>

      <input
        ref={file}
        type="file"
        accept="image/*"
        aria-label="카드 사진 넣기"
        hidden
        onChange={(e) => {
          const picture = e.target.files?.[0];
          e.target.value = "";
          if (picture) void readPhoto(picture);
        }}
      />
      <CardPicker
        open={picking}
        onClose={() => setPicking(false)}
        notes={notes}
        title={position ? `${position} · 카드 고르기` : "카드 고르기"}
        taken={taken}
        onPick={(cardId) => {
          setPicking(false);
          pick(cardId);
        }}
      />
    </dialog>
  );
}
