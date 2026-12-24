import { describe, expect, it } from "vitest";
import enhancements from "../../backend/app/data/enhancements.json";
import transformations from "../../backend/app/data/transformations.json";
import trinkets from "../../backend/app/data/trinkets.json";
import { hasIcon } from "../src/art/icons";
import { tileSize } from "../src/ui/itemsView";

describe("item pictures", () => {
  it.each([
    ["enhancement", enhancements],
    ["trinket", trinkets],
    ["transformation", transformations],
  ])("every live %s has one", (_, all: { id: string; status: string }[]) => {
    const live = all.filter((e) => e.status === "live");
    expect(live.length).toBeGreaterThan(5);
    expect(live.filter((e) => !hasIcon(e.id)).map((e) => e.id)).toEqual([]);
  });
});

describe("tileSize", () => {
  const room = { width: 1000, height: 400 };

  it("uses the largest size for a few items", () => {
    expect(tileSize(6, room, 10, 110)).toEqual({ size: 110, columns: 6 });
  });

  it("shrinks until they all fit", () => {
    for (const count of [20, 59, 90, 140]) {
      const { size, columns } = tileSize(count, room, 10, 110);
      expect(Math.ceil(count / columns) * (size + 10) - 10).toBeLessThanOrEqual(room.height);
      expect(columns * (size + 10) - 10).toBeLessThanOrEqual(room.width);
    }
  });
});
