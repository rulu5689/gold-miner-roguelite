import { describe, expect, it } from "vitest";
import { arrival, iosBrowser, isPad, luggage } from "../src/game/homeScreen";
import { newProfile } from "../src/game/profile";
import type { SavedRun } from "../src/game/savedRun";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";

describe("which browser the guide talks about", () => {
  it("tells the browsers on an iPhone apart", () => {
    expect(iosBrowser(`${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`, 5)).toBe("safari");
    expect(iosBrowser(`${IPHONE} Version/27.1 Mobile/15E148 Safari/604.1`, 5)).toBe("safari");
    expect(iosBrowser(`${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`, 5)).toBe("old-safari");
    expect(iosBrowser(`${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 5)).toBe("chrome");
    expect(iosBrowser(`${IPHONE} FxiOS/140.0 Mobile/15E148 Safari/605.1.15`, 5)).toBe("other");
    expect(iosBrowser(`${IPHONE} Version/18.0 EdgiOS/140.0.0.0 Mobile/15E148 Safari/604.1`, 5)).toBe("other");
  });

  it("notices a page inside another app", () => {
    expect(iosBrowser(`${IPHONE} Mobile/15E148`, 5)).toBe("in-app");
    expect(iosBrowser(`${IPHONE} Mobile/22G86 Instagram 390.0.0.28.85 (iPhone16,1)`, 5)).toBe("in-app");
    expect(iosBrowser(`${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1 Line/15.1.0`, 5)).toBe("in-app");
  });

  it("knows an iPad from the Mac it says it is, and leaves other devices alone", () => {
    expect(iosBrowser(MAC, 5)).toBe("safari");
    expect(isPad(MAC)).toBe(true);
    expect(isPad(IPHONE)).toBe(false);
    expect(iosBrowser(MAC, 0)).toBeNull();
    expect(iosBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", 5)).toBeNull();
  });
});

describe("what there is to bring along", () => {
  const run = { run_id: "a", level: 7 } as SavedRun;

  it("says it in words", () => {
    const all = { ...newProfile(), achievements: { a: 1, b: 2 }, discovered: ["x"], lifetime: { throws: 9 } };
    expect(luggage(all, run)).toBe("2 achievements, 1 found item and your run on level 7");
    expect(luggage({ ...newProfile(), achievements: { a: 1 } }, null)).toBe("1 achievement");
    expect(luggage({ ...newProfile(), lifetime: { throws: 9 } }, null)).toBe("what you've done so far");
  });

  it("is nothing for someone who hasn't played", () => expect(luggage(newProfile(), null)).toBeNull());
});

describe("opening it from the home screen", () => {
  const fresh = { settled: false, code: null, progress: false };

  it("fetches the progress it was sent with", () => {
    expect(arrival("?save=BCDF2345", true, fresh)).toEqual({ bring: "BCDF2345" });
    expect(arrival("?save=BCDF2345", true, { ...fresh, progress: true })).toEqual({ bring: "BCDF2345" }); // the first try didn't get through
  });

  it("does that only once: the address stays the same for good, and erased progress should stay erased", () => {
    expect(arrival("?save=BCDF2345", true, { ...fresh, settled: true })).toBeNull();
    expect(arrival("?save=BCDF2345", true, { ...fresh, code: "GHJK6789" })).toBeNull();
  });

  it("asks for a code when it came without one, but not those who have nothing to bring", () => {
    expect(arrival("", true, fresh)).toBe("ask");
    expect(arrival("?save=oops", true, fresh)).toBe("ask");
    expect(arrival("?save=new", true, fresh)).toBeNull();
    expect(arrival("", true, { ...fresh, progress: true })).toBeNull();
    expect(arrival("", true, { ...fresh, settled: true })).toBeNull();
  });

  it("leaves browsers alone", () => {
    expect(arrival("?save=BCDF2345", false, fresh)).toBeNull();
    expect(arrival("", false, fresh)).toBeNull();
  });
});
