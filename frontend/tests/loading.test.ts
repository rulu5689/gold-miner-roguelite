import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, GIVE_UP_MS, requestJson } from "../src/api/client";
import { hurriedSlice, Slices } from "../src/art/slices";
import { persist, RequestLine, RETRY_MS, SLOW_MS } from "../src/game/requestLine";
import type { GameApi } from "../src/api/game";
import type { RunState } from "../src/game/types";
import { isPlaying, takeStep } from "../src/scenes/flow";
import { FrameWatch, sharpnessFor } from "../src/ui/screen";

describe("Slices", () => {
  it("works in short stretches until it's done", () => {
    let clock = 0;
    const seen: number[] = [];
    function* work() {
      for (let i = 0; i < 5; i++) {
        seen.push(i);
        clock += 4; // every step takes 4 ms
        yield;
      }
    }
    const slices = new Slices(work(), () => clock);
    expect(slices.run(6)).toBe(false);
    expect(seen).toEqual([0, 1]);
    expect(slices.run(0)).toBe(false); // always at least one step
    expect(seen).toEqual([0, 1, 2]);
    expect(slices.run(100)).toBe(true);
    expect(seen).toHaveLength(5);
    expect(slices.steps).toBe(5);
    expect(slices.run(6)).toBe(true);
  });
});

describe("hurriedSlice", () => {
  it("keeps to its few milliseconds while frames are quick", () => {
    expect(hurriedSlice(12, 5)).toBe(12);
    expect(hurriedSlice(12, 33)).toBe(12);
  });

  it("works half the time on a slow computer, but never freezes the screen for long", () => {
    expect(hurriedSlice(12, 70)).toBe(70);
    expect(hurriedSlice(12, 900)).toBe(100);
  });
});

describe("RequestLine", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setup = () => {
    const events: string[] = [];
    const line = new RequestLine({ onWaiting: (w) => events.push(w ? "waiting" : "back"), onStopped: (why) => events.push(why) });
    return { line, events };
  };
  const after = <T>(ms: number, answer: T) => () => new Promise<T>((done) => setTimeout(() => done(answer), ms));

  it("makes calls one after another, whatever they take", async () => {
    const { line, events } = setup();
    const order: string[] = [];
    void line.send(after(300, "a")).then((a) => order.push(a));
    void line.send(after(10, "b")).then((b) => order.push(b));
    await vi.advanceTimersByTimeAsync(299);
    expect(order).toEqual([]);
    await vi.advanceTimersByTimeAsync(20);
    expect(order).toEqual(["a", "b"]);
    expect(events).toEqual([]);
  });

  it("is idle only when every call has its answer", async () => {
    const { line } = setup();
    expect(line.idle).toBe(true);
    void line.send(after(100, "a"));
    void line.send(after(100, "b"));
    await vi.advanceTimersByTimeAsync(150);
    expect(line.idle).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(line.idle).toBe(true);
  });

  it("says when an answer is overdue, and when it's here", async () => {
    const { line, events } = setup();
    void line.send(after(SLOW_MS + 500, 1));
    await vi.advanceTimersByTimeAsync(SLOW_MS);
    expect(events).toEqual(["waiting"]);
    await vi.advanceTimersByTimeAsync(500);
    expect(events).toEqual(["waiting", "back"]);
  });

  it("tries again when the connection drops, and goes on in order", async () => {
    const { line, events } = setup();
    const order: number[] = [];
    let tries = 0;
    void line.send(async () => (++tries < 3 ? Promise.reject(tries === 1 ? new TypeError("Failed to fetch") : new ApiError("busy", 503)) : 7)).then((x) => order.push(x));
    void line.send(async () => 8).then((x) => order.push(x));
    await vi.advanceTimersByTimeAsync(RETRY_MS[0] + RETRY_MS[1] + 1);
    expect(order).toEqual([7, 8]);
    expect(events).toEqual(["waiting", "back"]);
  });

  it("asks again when an answer never comes", async () => {
    const { line } = setup();
    let tries = 0;
    const got = vi.fn();
    const silent = (init?: RequestInit) => new Promise<Response>((_, fail) => init?.signal?.addEventListener("abort", () => fail(new DOMException("Aborted", "AbortError"))));
    const fakeFetch = ((_: string, init?: RequestInit) => (++tries === 1 ? silent(init) : Promise.resolve({ ok: true, status: 200, json: async () => 5 } as Response))) as typeof fetch;
    void line.send(() => requestJson<number>("", "/x", {}, fakeFetch)).then(got);
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS + RETRY_MS[0] + 1);
    expect(got).toHaveBeenCalledWith(5);
  });

  it("stops when the backend refuses a call (it may have got the lost one)", async () => {
    const { line, events } = setup();
    const got = vi.fn();
    void line.send(() => Promise.reject(new ApiError("Item 3 is not on the field", 400))).then(got);
    const later = vi.fn(async () => 1);
    void line.send(later).then(got);
    await vi.advanceTimersByTimeAsync(1000);
    expect(events).toEqual(["out-of-step"]);
    expect(got).not.toHaveBeenCalled();
    expect(later).not.toHaveBeenCalled();
  });

  it("gives up after about a minute", async () => {
    const { line, events } = setup();
    void line.send(() => Promise.reject(new TypeError("Failed to fetch")));
    await vi.advanceTimersByTimeAsync(RETRY_MS.reduce((a, b) => a + b) + 10);
    expect(events).toEqual(["waiting", "back", "unreachable"]);
  });

  it("once muted, still makes the calls but tells nobody", async () => {
    const { line, events } = setup();
    const got = vi.fn();
    const call = vi.fn(after(SLOW_MS * 2, 1));
    void line.send(call).then(got);
    line.mute();
    await vi.advanceTimersByTimeAsync(SLOW_MS * 3);
    expect(call).toHaveBeenCalled();
    expect(got).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });
});

describe("persist", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("gets there while the server wakes up, and says so meanwhile", async () => {
    const waiting: boolean[] = [];
    let awake = false;
    setTimeout(() => (awake = true), 5000);
    const got = persist(async () => (awake ? "run" : Promise.reject(new ApiError("starting", 502))), (w) => waiting.push(w));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await got).toBe("run");
    expect(waiting).toEqual([true, false]);
  });

  it("says nothing when the answer is quick, and passes a refusal on at once", async () => {
    const waiting = vi.fn();
    expect(await persist(async () => 1, waiting)).toBe(1);
    await expect(persist(() => Promise.reject(new ApiError("gone", 404)), waiting)).rejects.toThrow("gone");
    expect(waiting).not.toHaveBeenCalled();
  });
});

describe("A step between levels", () => {
  const run = (status: RunState["status"]) => ({ run_id: "r", status }) as RunState;
  const api = (now: RunState) => ({ getRun: vi.fn(async () => now) }) as unknown as GameApi & { getRun: ReturnType<typeof vi.fn> };
  const refused = () => Promise.reject(new ApiError("Not now", 400));

  it("counts as taken when only its answer got lost", async () => {
    expect(await takeStep(api(run("playing")), "r", refused, isPlaying)).toEqual(run("playing"));
  });

  it("fails when the backend really refuses", async () => {
    await expect(takeStep(api(run("choosing_upgrade")), "r", refused, isPlaying)).rejects.toThrow("Not now");
  });

  it("isn't looked up while the backend is out of reach: it's tried again first", async () => {
    const a = api(run("playing"));
    await expect(takeStep(a, "r", () => Promise.reject(new TypeError("Failed to fetch")), isPlaying)).rejects.toThrow("Failed to fetch");
    expect(a.getRun).not.toHaveBeenCalled();
  });
});

describe("Sharpness", () => {
  it("matches the screen's real pixels, within reason", () => {
    expect(sharpnessFor(1512, 982, 2)).toBe(1.6); // MacBook Pro 14"
    expect(sharpnessFor(1920, 1080, 1)).toBe(1); // Full HD
    expect(sharpnessFor(3840, 2160, 2)).toBe(2);
    expect(sharpnessFor(393, 852, 3)).toBe(1); // a phone
    expect(sharpnessFor(820, 1180, 2)).toBe(1.25); // a tablet
  });

  it("notices a computer that can't keep up, but not single hiccups or pauses", () => {
    const watch = new FrameWatch(25, 100);
    const feed = (ms: number, times: number) => Array.from({ length: times }, () => watch.tooSlow(ms)).some(Boolean);
    expect(feed(16.7, 300)).toBe(false);
    expect(feed(200, 3)).toBe(false);
    expect(feed(16.7, 97)).toBe(false);
    expect(feed(5000, 200)).toBe(false);
    expect(feed(33, 100)).toBe(true);
  });
});
