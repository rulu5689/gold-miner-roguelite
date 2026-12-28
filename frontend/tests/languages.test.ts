import { describe, expect, it } from "vitest";
import achievements from "../../backend/app/data/achievements.json";
import bosses from "../../backend/app/data/bosses.json";
import enhancements from "../../backend/app/data/enhancements.json";
import setpieces from "../../backend/app/data/setpieces.json";
import transformations from "../../backend/app/data/transformations.json";
import trinkets from "../../backend/app/data/trinkets.json";
import type { KeyValueStore } from "../src/game/profile";
import type { Synergy } from "../src/game/types";
import { language, LANGUAGES, loadLanguage, match, translate, WORDS, type Phrase } from "../src/i18n";
import { CONTENT, renameAll, renameMentions, type Content } from "../src/i18n/content";
import { breakLines } from "../src/i18n/lines";

const SOURCES = import.meta.glob("../src/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const code = Object.entries(SOURCES)
  .filter(([path]) => !/i18n\/(ja|zhHant)\//.test(path))
  .map(([, text]) => text)
  .join("\n");

const store = (language: string | null): KeyValueStore => ({ getItem: () => language, setItem: () => {}, removeItem: () => {} }) as KeyValueStore;
const TRANSLATED = ["zh-Hant", "ja"] as const;
const PHRASES = Object.keys(WORDS.ja) as Phrase[];
const gaps = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe("the player's language", () => {
  it("is English in the tests", () => expect(language).toBe("en"));

  it("follows the browser until one is chosen", () => {
    expect(match(["ja-JP", "en-US"])).toBe("ja");
    expect(match(["zh-TW"])).toBe("zh-Hant");
    expect(match(["zh-Hant-HK"])).toBe("zh-Hant");
    expect(match(["fr-FR", "ja"])).toBe("ja");
    expect(match(["en-GB", "ja"])).toBe("en");
    expect(match(["fr-FR"])).toBe("en");
    expect(match([])).toBe("en");
    expect(loadLanguage(store(null), ["ja"])).toBe("ja");
    expect(loadLanguage(store("en"), ["ja"])).toBe("en");
    expect(loadLanguage(store("zh-Hant"), ["en"])).toBe("zh-Hant");
    expect(loadLanguage(store("klingon"), ["ja"])).toBe("ja");
    expect(loadLanguage(null, ["ja"])).toBe("ja");
  });

  it("is listed by its own name", () => expect(LANGUAGES.map((l) => l.name)).toEqual(["English", "繁體中文", "日本語"]));
});

describe("texts", () => {
  it("fills the gaps in every language, and leaves out notes for translators", () => {
    expect(translate("en", "Level {n}", { n: 3 })).toBe("Level 3");
    expect(translate("en", "Level {n}#of an item", { n: 3 })).toBe("Level 3");
    expect(translate("zh-Hant", "Level {n}", { n: 3 })).toBe("第 3 關");
    expect(translate("ja", "Level {n}#of an item", { n: 3 })).toBe("レベル 3");
  });

  it.each(TRANSLATED)("%s has every gap of the English text and no other", (to) => {
    expect(PHRASES.filter((text) => gaps(text).join() !== gaps(WORDS[to][text]).join())).toEqual([]);
  });

  it.each(TRANSLATED)("%s keeps the tags of the guide", (to) => {
    const tags = (text: string) => (text.match(/<\/?\w+>/g) ?? []).join();
    expect(PHRASES.filter((text) => tags(text) !== tags(WORDS[to][text]))).toEqual([]);
  });

  it.each(TRANSLATED)("%s has no text left in English", (to) => {
    const same = PHRASES.filter((text) => WORDS[to][text] === text || WORDS[to][text].trim() === "");
    expect(same).toEqual(to === "ja" ? ["NEW"] : ["BOSS"]);
  });

  it("are all still used by the game", () => {
    const unused = PHRASES.filter((text) => !code.includes(JSON.stringify(text)));
    expect(unused).toEqual([]);
  });
});

type Thing = { id: string; name: string; description?: string; blurb?: string; status?: string; against?: { effect: string }; reward?: string };
const live = (things: readonly unknown[]) => (things as Thing[]).filter((thing) => (thing.status ?? "live") === "live");
const THINGS: Record<keyof Content, Thing[]> = {
  enhancements: live(enhancements),
  trinkets: live(trinkets),
  transformations: live(transformations),
  achievements: live(achievements),
  bosses: live(bosses.bosses),
  themes: live(setpieces.archetypes),
  synergies: [...new Map(enhancements.flatMap((e) => ("synergies" in e ? (e.synergies as Synergy[]) : [])).filter((s) => s.live).map((s) => [s.name, { id: s.name, name: s.name, description: s.effect }])).values()],
};

describe.each(TRANSLATED)("things from the backend in %s", (to) => {
  describe.each(Object.keys(THINGS) as (keyof Content)[])("%s", (kind) => {
    const words = CONTENT[to][kind];

    it("all have a name and a description, and there are no others", () => {
      expect(Object.keys(words).sort()).toEqual(THINGS[kind].map((thing) => thing.id).sort());
      expect(Object.values(words).filter(([name, description]) => !name.trim() || !description.trim())).toEqual([]);
    });

    it("have a third line where the English has one", () => {
      const expected = THINGS[kind].filter((thing) => thing.against || thing.reward).map((thing) => thing.id);
      expect(Object.keys(words).filter((id) => words[id][2]).sort()).toEqual(expected.sort());
    });

    it("have the numbers of the English text", () => {
      const numbers = (text: string) => (text.match(/\d[\d,.]*\d|\d/g) ?? []).map((n) => n.replace(/,/g, "")).sort();
      const wrong = THINGS[kind].filter((thing) => {
        const translated = numbers(words[thing.id][1]);
        return numbers(thing.description ?? thing.blurb!).some((n) => !translated.includes(n));
      });
      expect(wrong.map((thing) => [thing.description, words[thing.id][1]])).toEqual([]);
    });

    it("have names of their own", () => expect(new Set(Object.values(words).map(([name]) => name)).size).toBe(Object.keys(words).length));
  });
});

describe("answers from the backend", () => {
  it("are renamed wherever they mention something", () => {
    const answer = {
      boss: { id: "king_rex", name: "King Rex", blurb: "Pull out his bones" },
      upgrade_choices: [{ id: "magpie", name: "Magpie", description: "The hook came back empty", against: null }],
      field: { archetype: "gem_cave", archetype_name: "Gem Cave", archetype_blurb: "" },
      market: { offers: [{ upgrade: { id: "lead_line", name: "Lead Line", description: "", against: { boss: "nugget_burglar", effect: "?" } } }] },
      upgrade: { id: "seismograph", name: "Seismograph", description: "", synergies: [{ partner: "deep_diver", name: "Mine Elevator", effect: "", live: true }, { partner: "kraken", name: "Just an idea", effect: "", live: false }] },
      trinket: null,
    };
    const ja = renameMentions(structuredClone(answer), "ja");
    expect(ja.boss.name).toBe("キング・レックス");
    expect(ja.boss.blurb).toBe(CONTENT.ja.bosses.king_rex[1]);
    expect(ja.upgrade_choices[0].name).toBe("カササギ");
    expect(ja.field.archetype_name).toBe("宝石の洞くつ");
    expect(ja.upgrade.synergies.map((s) => [s.name, s.effect])).toEqual([CONTENT.ja.synergies["Mine Elevator"], ["Just an idea", ""]]);
    expect(renameMentions({ archetype: "rock_golem", archetype_name: "Rock Golem" }, "zh-Hant").archetype_name).toBe("岩石魔像");
    expect(ja.market.offers[0].upgrade.against).toEqual({ boss: "nugget_burglar", effect: CONTENT.ja.enhancements.lead_line[2] });
    expect(renameMentions(structuredClone(answer), "en")).toEqual(answer);
  });

  it("keep the English name of something unknown", () => {
    expect(renameAll([{ id: "brand_new", name: "Brand New" }], "trinkets", "ja")).toEqual([{ id: "brand_new", name: "Brand New" }]);
  });
});

describe("line breaks", () => {
  const wide = (text: string) => [...text].reduce((w, c) => w + (c > "\u2e80" ? 2 : 1), 0);
  const all = TRANSLATED.flatMap((to) => [...PHRASES.map((text) => WORDS[to][text]), ...Object.values(CONTENT[to]).flatMap((kind) => Object.values(kind).flatMap((words) => words.slice(1) as string[]))].map((text) => [to, text] as const));

  it.each([12, 20, 34])("no text is too wide or loses a letter at width %i", (width) => {
    for (const [to, text] of all) {
      for (const even of [false, true]) {
        const lines = breakLines(text, width, wide, to, even);
        for (const line of lines) expect(wide(line), text).toBeLessThanOrEqual(width);
        expect(lines.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
      }
    }
  });

  it("no line starts with a closing mark or ends with an opening one", () => {
    for (const [to, text] of all) {
      const lines = breakLines(text, 34, wide, to);
      for (const line of lines.slice(1)) expect(line, text).not.toMatch(/^[、。，：；？！」）ーっゃゅょッャュョ%]/);
      for (const line of lines.slice(0, -1)) expect(line, text).not.toMatch(/[「（$+]$/);
    }
  });

  it("numbers stay with what they count", () => {
    expect(breakLines("最多抓住 2 個小物品", 11, wide, "zh-Hant")).toEqual(["最多抓住", "2 個小物品"]);
    expect(breakLines("つかめるのは1投で1個だけ", 18, wide, "ja")).toEqual(["つかめるのは1投で", "1個だけ"]);
    expect(breakLines("近くの金（65 px以内）", 15, wide, "ja")).toEqual(["近くの金", "（65 px以内）"]);
    for (const [to, text] of all) {
      const lines = breakLines(text, 30, wide, to);
      lines.slice(1).forEach((line, i) => expect(/\d$/.test(lines[i]) && /^(個|秒|倍|次|顆|回|投|px)/.test(line), `${lines[i]} / ${line}`).toBe(false));
    }
  });

  it("even lines take no more lines than full ones", () => {
    for (const [to, text] of all) expect(breakLines(text, 30, wide, to, true).length).toBe(breakLines(text, 30, wide, to).length);
  });
});
