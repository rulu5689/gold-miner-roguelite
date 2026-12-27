import { UI_FONT } from "./style";

const FONT = UI_FONT.replace(/"/g, "'");

/** The Share sign as iPhones draw it: a box with an arrow pointing up out of it. */
const SHARE = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#7cc4ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-5px" aria-hidden="true"><path d="M12 15V3M8 6.5 12 2.8l4 3.7M7 10H5.5v11h13V10H17"/></svg>`;

/** For browsers that never let go of their bars (iPhones): how to play without them. */
export function homeScreenTip(): void {
  if (document.getElementById("home-tip")) return;
  const cover = document.createElement("div");
  cover.id = "home-tip";
  cover.style.cssText = `position:absolute;inset:0;z-index:10;display:grid;place-items:center;background:rgba(11,6,3,.72);font-family:${FONT};color:#fff3d6`;
  const box = document.createElement("div");
  box.style.cssText = "width:min(560px,92%);padding:14px 22px 16px;box-sizing:border-box;background:#2b1a0e;border:2px solid #d4a017;border-radius:14px;text-align:center;font-size:17px;line-height:1.5";
  box.innerHTML = `<div style="font-size:21px;font-weight:bold;color:#ffd54f;margin-bottom:6px">No browser bars at all</div>
    <div>This browser always keeps its bars. To play without them:</div>
    <div style="margin:6px 0;text-align:left;display:inline-block">1. Tap ${SHARE} <b>Share</b> (or the browser's menu)<br>2. Choose <b>Add to Home Screen</b><br>3. Open One More Rock from there</div>
    <div style="font-size:15px;color:#d7ccc8">It may start fresh there: a save code (in Options) brings your progress along.</div>`;
  const ok = document.createElement("button");
  ok.type = "button";
  ok.textContent = "Got it";
  ok.style.cssText = `margin-top:10px;min-width:170px;padding:11px;font:bold 17px ${FONT};color:#fff3d6;background:#6d4321;border:2px solid #ffe082;border-radius:10px`;
  ok.onclick = () => cover.remove();
  box.append(ok);
  cover.append(box);
  // Not for the game behind it
  for (const press of ["mousedown", "touchstart"]) cover.addEventListener(press, (e) => e.stopPropagation());
  document.getElementById("stage")!.append(cover); // so it's turned along with the game
}
