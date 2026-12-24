// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Look } from "@/lib/ownCards/recognizer";
import { CARD_NOTES } from "@/lib/ownCards/notes";

const QUAD = [[100, 50], [220, 50], [220, 258], [100, 258]] as const;
const sees = (cardId: string, orientation: "upright" | "reversed" = "upright", lying = false): Look => ({ hit: { cardId, orientation, quad: QUAD, lying }, trouble: null });
const NOTHING: Look = { hit: null, trouble: null };

let now: Look = NOTHING;
let opened = 0;
let closed = 0;
let fails = false;
let dies = false;
/** The card index never comes. */
let hangs = false;
/** A look that is answered only later. */
let slowLook: Promise<void> | null = null;
vi.mock("@/lib/ownCards/recognizer", () => ({
  openRecognizer: async (halt: AbortSignal) => {
    opened += 1;
    halt.addEventListener("abort", () => void (closed += 1));
    if (hangs) await new Promise((_, reject) => halt.addEventListener("abort", () => reject(halt.reason)));
    if (fails) throw new Error("no index");
    return {
      look: async () => {
        if (slowLook) await slowLook;
        if (dies) throw new Error("worker died");
        return now;
      },
    };
  },
}));

const ended: Array<() => void> = [];
const track = { stop: vi.fn(), readyState: "live", getCapabilities: () => ({}), addEventListener: (_: string, heard: () => void) => void ended.push(heard) };
const camera = vi.fn();
const settle = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const click = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle(10);
};

async function open(props: { taken?: string[]; onAccept?: (card: unknown) => void; onClose?: () => void } = {}) {
  // A fresh module each time: it remembers that the camera was opened on this visit.
  vi.resetModules();
  const { CardScanner } = await import("./CardScanner");
  const all = { notes: CARD_NOTES, acceptLabel: "이 자리에 놓기", position: "나의 마음", onAccept: vi.fn(), onClose: vi.fn(), ...props };
  const view = render(<CardScanner {...all} />);
  await settle(10);
  return { ...view, ...all, again: (more: object) => view.rerender(<CardScanner {...all} {...more} />) };
}

beforeEach(() => {
  vi.useFakeTimers();
  now = NOTHING;
  opened = 0;
  closed = 0;
  fails = false;
  dies = false;
  hangs = false;
  slowLook = null;
  ended.length = 0;
  track.readyState = "live";
  camera.mockReset().mockResolvedValue({ getTracks: () => [track], getVideoTracks: () => [track] });
  track.stop.mockReset();
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: camera } });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly done: () => void) {}
      observe() {
        this.done();
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(520);
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(720);
  vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(1280);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => undefined, getImageData: () => ({ data: new Uint8ClampedArray(4) }) } as never);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Names a card in the list that has just opened. */
const pick = async (typed: string, name: RegExp) => {
  const list = screen.getAllByRole("dialog").at(-1)!;
  fireEvent.change(within(list).getByRole("searchbox"), { target: { value: typed } });
  fireEvent.click(within(list).getByRole("button", { name }));
  await settle(50);
};
const said = () => screen.getByRole("status").textContent;

describe("the camera for one's own cards", () => {
  it("says why before the browser asks, and asks only on a tap", async () => {
    await open();
    expect(screen.getAllByText(/저장하거나 보내지 않아요/).length).toBeGreaterThan(0);
    expect(camera).not.toHaveBeenCalled();
    await click("카메라 켜기");
    expect(camera).toHaveBeenCalledTimes(1);
  });

  it("proposes the card it saw, with its note and page, and hands it over only when the visitor says so", async () => {
    const { onAccept } = await open();
    await click("카메라 켜기");
    now = sees("major-09-hermit", "reversed");
    await settle(600);
    expect(screen.getByText("이 카드가 맞나요? 원판 그림과 견주어 보세요")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("은둔자, 역방향으로 보여요");
    expect(screen.getByText(CARD_NOTES["major-09-hermit"]!.quote)).toBeTruthy();
    expect(onAccept).not.toHaveBeenCalled();
    await click("이 자리에 놓기");
    expect(onAccept).toHaveBeenCalledWith({ cardId: "major-09-hermit", orientation: "reversed" });
  });

  it("does not ask again about the card just laid, and names the next one", async () => {
    const { again } = await open();
    await click("카메라 켜기");
    now = sees("major-09-hermit");
    await settle(600);
    await click("이 자리에 놓기");
    again({ taken: ["major-09-hermit"], position: "막힌 곳" });
    await settle(1200);
    expect(screen.queryByRole("button", { name: "이 자리에 놓기" })).toBeNull();
    now = sees("cups-02");
    await settle(800);
    expect(screen.getByRole("status").textContent).toContain("컵 2");
    // One camera for all the places: a phone would ask for it again each time.
    expect(camera).toHaveBeenCalledTimes(1);
  });

  it("offers the nearest cards as a question when it cannot be sure, and names none itself", async () => {
    const { onAccept } = await open();
    await click("카메라 켜기");
    now = { hit: null, trouble: null, maybe: ["cups-02", "cups-06"] };
    await settle(2000);
    expect(screen.queryByText(/이 중에 있나요/)).toBeNull(); // not before it had its time to look
    await settle(6000);
    expect(screen.getByText("확실하지 않아요. 혹시 이 중에 있나요?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "이 자리에 놓기" })).toBeNull();
    await click("컵 6");
    await click("이 자리에 놓기");
    expect(onAccept).toHaveBeenCalledWith({ cardId: "cups-06", orientation: "upright" });
  });

  it("does not lay a card twice", async () => {
    await open({ taken: ["cups-02"] });
    await click("카메라 켜기");
    now = sees("cups-02");
    await settle(600);
    expect(screen.getByText("다른 자리에 이미 놓은 카드예요")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "이 자리에 놓기" }).disabled).toBe(true);
  });

  it("lets the visitor turn the card over or name another one", async () => {
    const { onAccept } = await open();
    await click("카메라 켜기");
    now = sees("cups-02");
    await settle(600);
    await click("역방향");
    await settle(500); // the camera still sees it upright: the visitor's word stands
    await click("다른 카드예요");
    const list = screen.getAllByRole("dialog").at(-1)!;
    fireEvent.change(within(list).getByRole("searchbox"), { target: { value: "컵3" } });
    fireEvent.click(within(list).getByRole("button", { name: /^컵 3/ }));
    await settle(800); // the same card is still under the camera: its answer does not come back
    expect(screen.getByRole("status").textContent).toContain("컵 3");
    await click("이 자리에 놓기");
    expect(onAccept).toHaveBeenCalledWith({ cardId: "cups-03", orientation: "reversed" });
  });

  it("follows a card that is turned or set upright, until the visitor says which way up it is", async () => {
    await open();
    await click("카메라 켜기");
    now = sees("cups-02", "reversed", true);
    await settle(600);
    expect(screen.getByText("카드가 옆으로 누워 있어요. 방향을 골라 주세요")).toBeTruthy();
    now = sees("cups-02", "upright");
    await settle(600);
    expect(screen.getByRole("status").textContent).toBe("컵 2, 정방향으로 보여요");
    expect(screen.queryByText(/옆으로 누워/)).toBeNull();
    now = sees("cups-02", "reversed");
    await settle(600);
    expect(screen.getByRole("status").textContent).toBe("컵 2, 역방향으로 보여요");
    await click("정방향");
    now = sees("cups-02", "reversed", true);
    await settle(600);
    expect(screen.getByRole("status").textContent).toBe("컵 2, 정방향으로 보여요");
  });

  it("takes no card lying on its side before the visitor has said which way up it is", async () => {
    const { onAccept } = await open();
    await click("카메라 켜기");
    now = sees("cups-02", "reversed", true);
    await settle(600);
    expect(said()).toBe("컵 2, 옆으로 누워 있어요. 방향을 골라 주세요");
    for (const name of ["정방향", "역방향"]) expect(screen.getByRole("button", { name }).getAttribute("aria-pressed")).toBe("false");
    await click("이 자리에 놓기");
    expect(onAccept).not.toHaveBeenCalled();
    await click("정방향");
    await settle(600);
    await click("이 자리에 놓기");
    expect(onAccept).toHaveBeenCalledWith({ cardId: "cups-02", orientation: "upright" });
  });

  it("puts no card of its own in the place of one the visitor named, until that one is let go", async () => {
    const { onAccept } = await open();
    await click("카메라 켜기");
    now = { hit: null, trouble: null, maybe: ["cups-02", "cups-06"] };
    await settle(8000);
    await click("컵 6");
    now = sees("cups-02");
    await settle(800);
    expect(said()).toContain("컵 6");
    now = sees("cups-06");
    await settle(800);
    now = sees("cups-02");
    await settle(800);
    expect(said()).toContain("컵 6");
    await click("카메라로 비추기");
    await settle(800);
    expect(said()).toContain("컵 2");
    await click("다른 카드예요");
    await pick("컵3", /^컵 3/);
    await settle(800);
    await click("이 자리에 놓기");
    expect(onAccept).toHaveBeenCalledWith({ cardId: "cups-03", orientation: "upright" });
  });

  it("does not offer the card just named and laid under the wrong name the camera has for it", async () => {
    const { again } = await open();
    await click("카메라 켜기");
    now = { hit: null, trouble: null, maybe: ["cups-02", "cups-06"] };
    await settle(8000);
    await click("컵 6");
    now = sees("cups-02");
    await settle(800);
    await click("이 자리에 놓기");
    again({ taken: ["cups-06"], position: "막힌 곳" });
    await settle(1200);
    expect(screen.queryByRole("button", { name: "이 자리에 놓기" })).toBeNull();
    // Another card, and the camera is asked again.
    now = sees("cups-05");
    await settle(800);
    expect(said()).toContain("컵 5");
  });

  it("still offers the next card when it was shown early, before a card named by hand with nothing under the camera was laid", async () => {
    const { again } = await open();
    await click("카메라 켜기");
    await settle(800);
    await click("직접 고르기");
    await pick("컵3", /^컵 3/);
    now = sees("cups-05");
    await settle(800);
    await click("이 자리에 놓기");
    again({ taken: ["cups-03"], position: "막힌 곳" });
    await settle(800);
    expect(said()).toContain("컵 5");
  });

  it("says that the card index is slow, not that the camera waits, and starts afresh on another try", async () => {
    await open();
    hangs = true;
    await click("카메라 켜기");
    expect(said()).toBe("카드 그림을 불러오고 있어요");
    await settle(9000);
    expect(said()).toContain("연결이 느린가 봐요");
    hangs = false;
    await click("카메라 다시 켜기");
    await settle(100);
    // The one that hung is stopped, not left to load beside the new one, and says nothing more.
    expect([opened, closed]).toEqual([2, 1]);
    expect(said()).not.toContain("불러오지 못했어요");
    now = sees("cups-02");
    await settle(600);
    expect(said()).toContain("컵 2");
  });

  it("does not keep a camera on that opened while the page was out of sight", async () => {
    await open();
    let give!: (stream: unknown) => void;
    camera.mockReset().mockReturnValueOnce(new Promise((done) => (give = done))).mockResolvedValue({ getTracks: () => [track], getVideoTracks: () => [track] });
    await click("카메라 켜기");
    const sight = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    give({ getTracks: () => [track], getVideoTracks: () => [track] });
    await settle(50);
    expect(track.stop).toHaveBeenCalledTimes(1);
    sight.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    await settle(100);
    expect(camera).toHaveBeenCalledTimes(2);
    now = sees("cups-02");
    await settle(600);
    expect(said()).toContain("컵 2");
  });

  it("asks for the camera again when it is taken away, and says so when it does not last", async () => {
    await open();
    await click("카메라 켜기");
    await settle(9000);
    ended.at(-1)!();
    await settle(50);
    expect(camera).toHaveBeenCalledTimes(2);
    ended.at(-1)!();
    await settle(50);
    expect(camera).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status").textContent).toBe("카메라를 켜지 못했어요");
    expect(screen.getByRole("button", { name: "카메라 다시 켜기" })).toBeTruthy();
  });

  it("turns the camera off while the page is out of sight, and on again after", async () => {
    const lock = vi.fn(async () => ({ release: async () => undefined }));
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: lock } });
    await open();
    await click("카메라 켜기");
    expect(lock).toHaveBeenCalledTimes(1);
    const sight = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(track.stop).toHaveBeenCalled();
    track.readyState = "ended";
    sight.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    track.readyState = "live";
    expect(said()).toBe("카메라를 켜고 있어요");
    await settle(50);
    expect(camera).toHaveBeenCalledTimes(2);
    expect(lock).toHaveBeenCalledTimes(2); // the phone lets go of it by itself when the page is hidden
  });

  it("starts no recogniser once it has been closed while the camera was opening, and closes the one it has", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => new Promise((done) => setTimeout(done, 300)));
    const first = await open();
    await click("카메라 켜기");
    first.unmount();
    await settle(600);
    expect(opened).toBe(0);
    const second = await open();
    await click("카메라 켜기");
    await settle(600);
    expect([opened, closed]).toEqual([1, 0]);
    second.unmount();
    await settle(10);
    expect(closed).toBe(1);
  });

  it("offers another try when the recogniser dies while it looks", async () => {
    await open();
    await click("카메라 켜기");
    dies = true;
    await settle(300);
    expect(screen.getByRole("status").textContent).toBe("카드 알아보기를 불러오지 못했어요");
    dies = false;
    await click("카메라 다시 켜기");
    now = sees("cups-02");
    await settle(600);
    expect(screen.getByRole("status").textContent).toContain("컵 2");
    expect(opened).toBe(2);
  });

  describe("with a photo", () => {
    it("says nothing about a photo still being read once a card has been named by hand and laid", async () => {
      vi.stubGlobal("createImageBitmap", async () => ({ width: 800, height: 1200, close: () => undefined }));
      const { container, onAccept, again } = await open();
      let done!: () => void;
      slowLook = new Promise((resolve) => (done = resolve));
      now = sees("major-09-hermit");
      fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] } });
      await settle(50);
      expect(screen.getAllByText("사진을 보고 있어요")).not.toHaveLength(0);
      await click("직접 고르기");
      await pick("컵3", /^컵 3/);
      expect(screen.queryByText("사진을 보고 있어요")).toBeNull();
      await click("이 자리에 놓기");
      expect(onAccept).toHaveBeenCalledWith({ cardId: "cups-03", orientation: "upright" });
      again({ taken: ["cups-03"], position: "막힌 곳" });
      slowLook = null;
      done();
      await settle(100);
      expect(screen.queryByText("은둔자")).toBeNull();
      expect(screen.queryByRole("button", { name: "이 자리에 놓기" })).toBeNull();
    });

    const choose = async () => {
      fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], "card.jpg", { type: "image/jpeg" })] } });
      await settle(20);
    };
    let decode = 0;
    beforeEach(() => {
      decode = 0;
      vi.stubGlobal("createImageBitmap", () => new Promise((done) => setTimeout(() => done({ width: 600, height: 1000, close: () => undefined }), decode)));
    });

    it("does not blame the photo when the card names did not come, and loads them again for the next", async () => {
      await open();
      fails = true;
      await choose();
      expect(screen.getByRole("status").textContent).toBe("카드 알아보기를 불러오지 못했어요");
      fails = false;
      now = sees("major-17-star");
      await choose();
      expect(screen.getByRole("status").textContent).toBe("별, 정방향으로 보여요");
      expect(opened).toBe(2);
    });

    it("lets a photo go when the camera is chosen while it is still being read", async () => {
      await open();
      decode = 1500;
      now = sees("major-19-sun");
      await choose();
      now = NOTHING;
      await click("카메라로 비추기");
      now = sees("major-19-sun");
      await settle(20); // too soon for the camera itself to be sure
      now = NOTHING;
      await settle(2000);
      expect(screen.getByRole("status").textContent).not.toContain("태양");
    });
  });

  it.each([
    ["NotAllowedError", "카메라가 꺼져 있어요"],
    ["NotFoundError", "여기서는 카메라를 쓸 수 없어요"],
    ["NotReadableError", "카메라를 켜지 못했어요"],
  ])("goes on without the camera after %s", async (name, title) => {
    camera.mockRejectedValue(new DOMException("x", name));
    await open();
    await click("카메라 켜기");
    expect(screen.getByRole("status").textContent).toBe(title);
    expect(screen.getByRole("button", { name: "직접 고르기" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "사진으로 넣기" })).toBeTruthy();
  });

  it("says so when the browser's question goes unanswered", async () => {
    camera.mockReturnValue(new Promise(() => undefined));
    await open();
    await click("카메라 켜기");
    await settle(8100);
    expect(screen.getByRole("status").textContent).toContain("'허용'을 눌러 주세요");
    expect(screen.getByRole("button", { name: "카메라 다시 켜기" })).toBeTruthy();
  });

  it("turns the camera off when it is closed, and when the card names cannot be loaded", async () => {
    const { unmount } = await open();
    await click("카메라 켜기");
    unmount();
    expect(track.stop).toHaveBeenCalled();
    track.stop.mockReset();
    fails = true;
    await open();
    await click("카메라 켜기");
    expect(screen.getByRole("status").textContent).toBe("카드 알아보기를 불러오지 못했어요");
    expect(track.stop).toHaveBeenCalled();
    expect(opened).toBe(2);
  });

  it("offers only the names in the Android app, whose window has no camera or file chooser", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 15; wv) StarlogApp/1.0.0");
    await open();
    expect(screen.queryByRole("button", { name: /카메라 (다시 )?켜기|사진으로 넣기/ })).toBeNull();
    expect(screen.getByRole("button", { name: "직접 고르기" })).toBeTruthy();
  });
});
