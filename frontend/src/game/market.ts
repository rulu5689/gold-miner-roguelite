/** The market after a boss: what buying costs you, and what its merchant has to say about it. The backend decides. */
import { t } from "../i18n";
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
    t("Welcome! What have I got? No idea. Buy it and tell me."),
    t("Squint's the name. The price is final. And random."),
    t("Big fellow down there gone? Lovely. I've got just the thing!"),
    t("Packed it and priced it myself. In the dark."),
  ],
  poor: [t("Your pockets don't jingle enough for that one."), t("Can't do credit. I'd never find you again.")],
  look_steal: [t("Oh, that old thing? Somebody dropped it."), t("Is that a two or a seven? Call it cheap."), t("Take it, it's only collecting dust.")],
  look_fair: [t("A fair price! I think. Is it?"), t("Good, solid... whatever it is.")],
  look_steep: [t("Ah, my masterpiece! Probably in there."), t("Feel the weight of it! Must be worth a fortune."), t("One of a kind. I hope that's a good thing.")],
  sold_steal: [t("Ha! Sucker. ...Right?"), t("Oh! So that's where I left it.")],
  sold_fair: [t("Pleasure doing business!"), t("Is that what it was? Fancy that.")],
  sold_steep: [t("You're my favourite customer. Whoever you are."), t("I'm retiring! ...Same time after the next one?")],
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
