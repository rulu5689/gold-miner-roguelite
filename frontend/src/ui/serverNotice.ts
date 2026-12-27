import type Phaser from "phaser";
import { t } from "../i18n";
import { panel, textStyle } from "./style";
import { forTouch } from "./touch";

/** "Waiting for the game server...", around (0, 0) in menu units. */
export function serverNotice(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const notice = scene.add.container(0, 0);
  const [w, h] = forTouch([780, 180], [600, 144]);
  notice.add([
    panel(scene, -w / 2, -h / 2, w, h, 0.95),
    scene.add.text(0, forTouch(-42, -32), t("Waiting for the game server..."), textStyle(forTouch(34, 26), "#ffe0b2", { fontStyle: "bold" })).setOrigin(0.5),
    scene.add.text(0, forTouch(8, 6), t("If it was asleep, waking up can take a minute."), textStyle(forTouch(26, 19), "#d7ccc8")).setOrigin(0.5),
  ]);
  for (const i of [0, 1, 2]) {
    const nugget = scene.add.circle((i - 1) * 26, h / 2 - 28, 7, 0xffca28);
    notice.add(nugget);
    scene.tweens.add({ targets: nugget, y: h / 2 - 36, scale: 1.25, alpha: { from: 0.45, to: 1 }, delay: i * 160, duration: 480, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  }
  return notice;
}
