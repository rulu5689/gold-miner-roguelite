/** The market after a boss: what buying costs you, and what its merchant has to say about it. The backend decides. */
import type { MarketOffer, RunState } from "./types";

type Shopper = Pick<RunState, "money" | "target" | "market">;

/** Still to earn on the next level. */
export const toGo = (run: Pick<RunState, "money" | "target">): number => Math.max(0, run.target - run.money);

export const canAfford = (run: Shopper, offer: MarketOffer): boolean => !offer.sold && offer.price <= (run.market?.purse ?? 0);

/** What's left to spend, and to earn on the next level, once `price` is paid. */
export function afterBuying(run: Shopper, price: number): { purse: number; toGo: number } {
  const { purse = 0, quota = 0 } = run.market ?? {};
  return { purse: purse - price, toGo: Math.max(0, Math.min(run.target - run.money + price, quota)) };
}

export type PriceFeel = "steal" | "fair" | "steep";

export function priceFeel(price: number, quota: number): PriceFeel {
  if (price <= 200) return "steal";
  return price >= quota * 0.7 ? "steep" : "fair";
}

export type Remark = "hello" | "poor" | `look_${PriceFeel}` | `sold_${PriceFeel}`;

const LINES: Record<Remark, readonly string[]> = {
  hello: [
    "Welcome! What have I got? No idea. Buy it and tell me.",
    "Squint's the name. The price is final. And random.",
    "Big fellow down there gone? Lovely. I've got just the thing!",
    "Packed it and priced it myself. In the dark.",
  ],
  poor: ["Your pockets don't jingle enough for that one.", "Can't do credit. I'd never find you again."],
  look_steal: ["Oh, that old thing? Somebody dropped it.", "Is that a two or a seven? Call it cheap.", "Take it, it's only collecting dust."],
  look_fair: ["A fair price! I think. Is it?", "Good, solid... whatever it is."],
  look_steep: ["Ah, my masterpiece! Probably in there.", "Feel the weight of it! Must be worth a fortune.", "One of a kind. I hope that's a good thing."],
  sold_steal: ["Ha! Sucker. ...Right?", "Oh! So that's where I left it."],
  sold_fair: ["Pleasure doing business!", "Is that what it was? Fancy that."],
  sold_steep: ["You're my favourite customer. Whoever you are.", "I'm retiring! ...Same time after the next one?"],
};

/** What the Enter key does at the market: the arrow keys are on a trinket, a card is selected, or neither. */
export function onEnter(atTrinket: boolean, selected: boolean): "swap" | "buy" | "leave" {
  if (atTrinket) return "swap";
  return selected ? "buy" : "leave";
}

/** One of the lines for the occasion; `n` picks which (the same `n`, the same line). */
export function remark(kind: Remark, n: number): string {
  const lines = LINES[kind];
  return lines[Math.abs(Math.trunc(n)) % lines.length];
}

export const REMARKS = Object.keys(LINES) as Remark[];
