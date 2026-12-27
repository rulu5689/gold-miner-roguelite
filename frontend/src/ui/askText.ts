import { t } from "../i18n";
import { UI_FONT } from "./style";

/**
 * Ask for a line of text with a real HTML field over the game, so phones show their keyboard and
 * pasting works. Resolves to what was typed, or null when cancelled.
 */
export function askText(title: string, action: string, maxLength: number): Promise<string | null> {
  return new Promise((resolve) => {
    const cover = document.createElement("div");
    cover.style.cssText = `position:fixed;inset:0;z-index:10;display:flex;justify-content:center;align-items:flex-start;padding-top:12vh;background:rgba(11,6,3,.75);font-family:${UI_FONT.replace(/"/g, "'")};color:#fff3d6`;
    const form = document.createElement("form");
    form.style.cssText = "display:flex;flex-direction:column;gap:14px;width:min(340px,86vw);padding:20px;box-sizing:border-box;background:#2b1a0e;border:2px solid #d4a017;border-radius:14px;text-align:center";
    const label = document.createElement("label");
    label.textContent = title;
    label.style.cssText = "font-size:19px;font-weight:bold;color:#ffd54f";
    const input = document.createElement("input");
    input.id = label.htmlFor = "ask-text";
    input.maxLength = maxLength;
    input.autocomplete = "off";
    input.autocapitalize = "characters";
    input.spellcheck = false;
    // At least 16px, or iPhones zoom in; the page turns selecting off, which would block typing there.
    input.style.cssText = "font:bold 24px monospace;letter-spacing:2px;text-align:center;text-transform:uppercase;padding:10px;border-radius:8px;border:2px solid #8d6e63;background:#1c120b;color:#fff3d6;user-select:text;-webkit-user-select:text;min-width:0";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:12px";
    const button = (text: string, type: "submit" | "button") => {
      const b = document.createElement("button");
      b.type = type;
      b.textContent = text;
      b.style.cssText = `flex:1;padding:12px;font:bold 17px ${UI_FONT.replace(/"/g, "'")};color:#fff3d6;background:${type === "submit" ? "#6d4321" : "#3b2414"};border:2px solid ${type === "submit" ? "#ffe082" : "#8d6e63"};border-radius:10px;cursor:pointer`;
      row.append(b);
      return b;
    };
    const done = (value: string | null) => {
      cover.remove();
      resolve(value);
    };
    button(t("Cancel"), "button").onclick = () => done(null);
    button(action, "submit");
    form.append(label, input, row);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (input.value.trim()) done(input.value);
    };
    // Typing here isn't playing: keep keys away from the game.
    cover.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") done(null);
    };
    cover.onkeyup = (e) => e.stopPropagation();
    // Phaser hears presses anywhere on the page: without this, they'd also press the game's buttons behind.
    // Releases do go through, so it never thinks a finger is still down.
    for (const press of ["mousedown", "touchstart"]) cover.addEventListener(press, (e) => e.stopPropagation());
    cover.append(form);
    document.body.append(cover);
    input.focus();
  });
}
