import { describe, expect, it } from "vitest";
import { barNotes, midiToHz, STEPS_PER_BAR } from "../src/audio/music";
import { sound } from "../src/audio/sound";

describe("music", () => {
  it("is the same for the same seed and bar", () => {
    expect(barNotes(7, 3)).toEqual(barNotes(7, 3));
    expect(barNotes(7, 3)).not.toEqual(barNotes(8, 3));
  });

  it("keeps every note inside its bar and in A minor pentatonic", () => {
    const pentatonic = new Set([9, 0, 2, 4, 7]); // A C D E G
    for (let bar = 0; bar < 32; bar++) {
      const { bass, lead, hats } = barNotes(42, bar);
      for (const n of [...bass, ...lead]) {
        expect(n.step).toBeGreaterThanOrEqual(0);
        expect(n.step + n.len).toBeLessThanOrEqual(STEPS_PER_BAR + 2);
      }
      for (const n of lead) expect(pentatonic.has(n.midi % 12)).toBe(true);
      expect(hats.every((h) => h >= 0 && h < STEPS_PER_BAR)).toBe(true);
    }
  });

  it("gets busier in the last seconds (intensity 1)", () => {
    let calm = 0;
    let hurry = 0;
    for (let bar = 0; bar < 64; bar++) {
      calm += barNotes(5, bar, 0).lead.length + barNotes(5, bar, 0).hats.length;
      hurry += barNotes(5, bar, 1).lead.length + barNotes(5, bar, 1).hats.length;
    }
    expect(hurry).toBeGreaterThan(calm * 1.3);
  });

  it("tunes A4 to 440 Hz", () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(81)).toBeCloseTo(880);
  });
});

describe("sound engine without an audio context", () => {
  it("does nothing instead of crashing", () => {
    expect(() => {
      sound.attach(null);
      sound.setVolumes({ master: 0.5, music: 0.5, sfx: 0.5 });
      sound.throwHook();
      sound.coin(500);
      sound.explosion();
      sound.startMusic(1);
      sound.setIntensity(1);
      sound.stopMusic();
    }).not.toThrow();
  });
});
