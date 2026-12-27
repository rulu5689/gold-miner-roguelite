import { describe, expect, it } from "vitest";
import enhancements from "../../backend/app/data/enhancements.json";
import transformations from "../../backend/app/data/transformations.json";
import trinkets from "../../backend/app/data/trinkets.json";
import { hasIcon } from "../src/art/icons";
import type { Grade } from "../src/game/types";
import { byGrade, tileSize, yours } from "../src/ui/itemsView";
import { GRADE_COLOR } from "../src/ui/style";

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

describe("grades", () => {
  const live = [...enhancements, ...trinkets].filter((e) => e.status === "live") as { id: string; grade: Grade }[];

  it("has a colour for every live item, one per grade", () => {
    expect(live.filter((e) => !(e.grade in GRADE_COLOR)).map((e) => e.id)).toEqual([]);
    expect(new Set(Object.values(GRADE_COLOR)).size).toBe(4);
  });

  it("puts the strongest first", () => {
    const order = [...live].sort(byGrade).map((e) => e.grade);
    expect([...new Set(order)]).toEqual(["SS", "S", "A", "B"]);
    expect(order.filter((g, i) => i > 0 && g !== order[i - 1])).toHaveLength(3); // each grade in one block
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

describe("yours", () => {
  it("lists what you own, group by group, with the trinkets in your bag last", () => {
    const item = (id: string, owned = 1, bagged = false) => ({ id, owned, bagged });
    const groups = [[item("magnetron")], [item("thunderbolt"), item("rocket", 0)], [item("lamp"), item("coin", 1, true)], [item("reel", 2)]];
    expect(yours(groups).map((e) => e.id)).toEqual(["magnetron", "thunderbolt", "lamp", "reel", "coin"]);
    expect(yours([[item("rocket", 0)]])).toEqual([]);
  });
});
