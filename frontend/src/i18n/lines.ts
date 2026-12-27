/**
 * Line breaks for Chinese and Japanese. Phaser only breaks lines at spaces, and there are hardly any. Here a line may
 * end after any word, but none starts with a closing mark or a small kana, or ends with an opening bracket.
 */

/** Never the first on a line. */
const CLOSING = /^[、。，．・：；？！…‥—–～〜ー々％%」』）】〉》〕\])},.!?:;’”ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ]/;
/** Never the last on a line. */
const OPENING = /[「『（【〈《〔[({‘“$＄+＋★]$/;
/** Little words that belong to the one before. */
const TRAILING = { ja: /^[぀-ゟ]+$/, zh: /^[的了嗎呢吧啊們著過個]$/ };
const DENSE = /[぀-ヿ㐀-鿿豈-﫿＀-￯]/;
/** What a number counts ("5 秒", "65 px", "1個"): it stays with its number, across a space too. */
const UNIT = /^(px|[^\s!-~、-〿！-～]{1,2})$/;
/** Longer than this, words aren't kept together any more. */
const TOGETHER = 9;

type Segments = (text: string) => string[];

/** The words of a text, spaces included. Older browsers can't tell: there every letter counts as one. */
function segmenter(locale: string): Segments {
  if (typeof Intl === "undefined" || !("Segmenter" in Intl)) return (text) => text.match(/\s+|[!-~¡-ɏ]+|./gu) ?? [];
  const words = new Intl.Segmenter(locale, { granularity: "word" });
  return (text) => Array.from(words.segment(text), (s) => s.segment);
}

/** Pieces of a text that stay on one line, however long the line. */
export function pieces(text: string, locale: string, segments: Segments = segmenter(locale)): string[] {
  const trailing = locale.startsWith("ja") ? TRAILING.ja : TRAILING.zh;
  const out: string[] = [];
  for (const word of segments(text)) {
    const last = out.length - 1;
    const before = out[last] ?? "";
    const glued =
      before !== "" &&
      !/\s$/.test(before) &&
      !/^\s/.test(word) &&
      (CLOSING.test(word) || OPENING.test(before) || (!DENSE.test(before.slice(-1)) && !DENSE.test(word[0])) || (/\d( px)?$/.test(before) && UNIT.test(word)) || (trailing.test(word) && !CLOSING.test(before.slice(-1)) && before.length + word.length <= TOGETHER));
    if (glued) out[last] += word;
    else if (before === " " && /\d$/.test(out[last - 1] ?? "") && UNIT.test(word)) out.splice(last - 1, 2, `${out[last - 1]} ${word}`);
    else out.push(word);
  }
  return out;
}

/** The same for texts on the web page itself (with the style `word-break: keep-all`): marks where a line may end. */
export function markBreaks(element: Element, locale: string): void {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) walker.currentNode.nodeValue = pieces(walker.currentNode.nodeValue ?? "", locale).join("\u200b");
}

/** Fill lines up to `width`; `measure` tells how wide a text is. */
function fill(all: readonly string[], width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const piece of all) {
    if (line === "" && lines.length > 0 && piece.trim() === "") continue; // no space at the start of a line
    if (line === "" || measure((line + piece).trimEnd()) <= width) line += piece;
    else {
      lines.push(line.trimEnd());
      line = piece.trimStart();
    }
    // Too long for a line of its own: break it anywhere
    while (line.length > 1 && measure(line.trimEnd()) > width) {
      let n = line.length - 1;
      while (n > 1 && measure(line.slice(0, n)) > width) n--;
      lines.push(line.slice(0, n));
      line = line.slice(n);
    }
  }
  if (line.trimEnd() !== "" || lines.length === 0) lines.push(line.trimEnd());
  return lines;
}

/** Break a text into lines of at most `width`. `even`: lines about equally long (for centred texts), rather than one word left over at the end. */
export function breakLines(text: string, width: number, measure: (text: string) => number, locale: string, even = false): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const all = pieces(paragraph, locale);
    const lines = fill(all, width, measure);
    if (!even || lines.length < 2) return lines;
    let [low, high] = [width / 2, width];
    for (let i = 0; i < 6; i++) {
      const middle = (low + high) / 2;
      if (fill(all, middle, measure).length > lines.length) low = middle;
      else high = middle;
    }
    return fill(all, high, measure);
  });
}
