import { isDense, language, type Language } from ".";

/** Letters the Latin fonts don't have come from these: what Macs and iPhones, Windows and Android have for each language. */
const EAST_ASIAN: Record<Language, string> = {
  en: "",
  "zh-Hant": '"PingFang TC", "Microsoft JhengHei UI", "Microsoft JhengHei", "Noto Sans TC", "Noto Sans CJK TC", ',
  ja: '"Hiragino Sans", "Yu Gothic UI", Meiryo, "Noto Sans JP", "Noto Sans CJK JP", ',
};

export const UI_FONT = `"Trebuchet MS", "Segoe UI", Verdana, ${EAST_ASIAN[language]}sans-serif`;
export const TITLE_FONT = isDense ? UI_FONT : 'Georgia, "Times New Roman", serif';
