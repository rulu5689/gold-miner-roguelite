/** A picture for every enhancement, trinket and transformation, by id. Shown on cards, in the HUD and on the Items screen. */
import type Phaser from "phaser";
import { ART_SCALE, glow, LINE, oval, paint, ramp, rounded, seeded, solid, sparkle, type Ctx } from "./canvas";
import { COMPANION_ART } from "./companionArt";
import { HEAD_ART } from "./hookArt";
import {
  arrow, at, bang, BLUE, claw, clock, coin, COPPER, cycle, dynamite, flame, flatCoin, fuse, gear, glint, glove, GOLD, GOLD_CLAW, GREEN,
  hourglass, letters, lightning, MAGNET_CLAW, nugget, RED, rock, rope, shape, slant, speedLines, star, STEEL, stroke, tag, VIOLET, winch, WOOD,
} from "./iconParts";
import { drawHat, GEAR_ART, OVER_HAT, type Gear } from "./minerArt";
import { drawBarrel, drawChest, drawCrystalCluster, drawKeg } from "./itemArt";
import { drawDiamond, drawFlipCoin, drawGem, drawPickaxe, drawPoster, drawSandstone } from "./textures";

type Draw = (ctx: Ctx) => void;

const hat = (gear: Gear, scale: number, y: number, x = 0): Draw => (ctx) => at(ctx, x, y, scale, 0, () => {
  if (OVER_HAT.includes(gear)) drawHat(ctx, 0, 0);
  GEAR_ART[gear](ctx, 0, 0);
});

const ENHANCEMENTS: Record<string, Draw> = {
  quick_reel: (ctx) => {
    winch(ctx, -3, 6, 19);
    speedLines(ctx, -14, 13, 0, 11);
    arrow(ctx, 19, 14, 1);
  },
  magnetic_hook: (ctx) => {
    claw(ctx, 0, -13, 1.35, 0.5, 0, MAGNET_CLAW);
    nugget(ctx, 0, 17, 9);
    for (const s of [-1, 1]) stroke(ctx, `M${s * 25} 8 Q${s * 27} 17 ${s * 21} 24`, "#8fd6ff", 2.2, 1.4);
  },
  heavy_duty: (ctx) => {
    stroke(ctx, "M-9 -6 V-13 Q-9 -24 0 -24 Q9 -24 9 -13 V-6", STEEL[1], 6, 2.4);
    shape(ctx, "M-15 -9 H15 L24 17 Q25 24 18 24 H-18 Q-25 24 -24 17 Z", ramp(ctx, -20, -10, 20, 24, "#8b98a1", "#4d5962", "#272f35"), 2.6);
    letters(ctx, "1T", 0, 9, 19, "#ffe27a", "#1c2226", 4);
    glint(ctx, -14, 1, 1.8, 7, 0.3, 0.45);
  },
  double_hook: (ctx) => {
    rope(ctx, "M0 -30 L-12 -14 M0 -30 L12 -14");
    claw(ctx, -13, -9, 0.95, 0.4);
    claw(ctx, 13, -9, 0.95, 0.4);
    nugget(ctx, -13, 14, 6.5, 4);
    nugget(ctx, 13, 14, 6.5, 8);
  },
  precision: (ctx) => {
    nugget(ctx, 0, 0, 11);
    stroke(ctx, new Path2D("M20 0 A20 20 0 1 1 -20 0 A20 20 0 1 1 20 0"), "#ff5a48", 3.2, 2.2);
    stroke(ctx, "M0 -28 V-14 M0 28 V14 M-28 0 H-14 M28 0 H14", "#ff5a48", 3.2, 2.2);
  },
  lucky_strike: (ctx) => {
    bang(ctx, 3, 5, 23, 11);
    at(ctx, -5, -6, 0.9, -0.5, () => drawPickaxe(ctx));
    tag(ctx, "x2");
  },
  overtime: (ctx) => {
    clock(ctx, -2, -1, 23);
    tag(ctx, "+5s", "#bff27a");
  },
  midas_touch: (ctx) => {
    coin(ctx, -4, -1, 21);
    arrow(ctx, 17, 12, 1.15);
    sparkle(ctx, 16, -18, 9);
  },
  demolition_expert: (ctx) => {
    bang(ctx, 0, -1, 28, 12, 5);
    at(ctx, -4, -3, 1, -0.2, () => drawBarrel(ctx, 0, 0, 13));
    coin(ctx, 16, 17, 10);
  },
  interest: (ctx) => {
    // A piggy bank
    const pink = slant(ctx, 0, 6, 20, ["#ffd6de", "#f492a8", "#c25573"]);
    for (const x of [-12, 7]) solid(ctx, rounded(x, 16, 7, 9, 2), "#d4708b", 2);
    stroke(ctx, "M-20 4 q-7 -2 -5 -8", "#e88199", 2.6);
    solid(ctx, oval(-1, 6, 20, 15.5), pink);
    shape(ctx, "M8 -8 L17 -15 L18 -3 Z", "#f492a8", 2);
    solid(ctx, oval(18.6, 8, 5.6, 6.4), "#ffbccb", 2);
    ctx.fillStyle = LINE;
    for (const y of [6, 10]) ctx.fill(oval(19.4, y, 1.1, 1.5));
    ctx.fill(oval(11, 2, 2, 2.4));
    solid(ctx, rounded(-9, -9.4, 13, 2.6, 1.3), "#7d2b44", 1);
    coin(ctx, -2.5, -18, 9.5);
    glint(ctx, -11, -2, 5, 2, -0.5, 0.5);
  },
  dynamite: (ctx) => {
    dynamite(ctx, -10, 6, 1.12, -0.2);
    dynamite(ctx, 10, 6, 1.12, 0.2);
    dynamite(ctx, 0, 5, 1.22, 0);
    stroke(ctx, "M-15 8 Q0 13 15 8", "#5b3a1e", 3.4);
    fuse(ctx, 0, -14, 10, -23);
  },
  time_freeze: (ctx) => {
    clock(ctx, 0, 0, 22, ["#f2fcff", "#9ed8f7", "#4a94cf", "#1f558f"], "#e4f7ff");
    for (const [x, l] of [[-16, 9], [-7, 13], [3, 8], [12, 12]]) shape(ctx, `M${x - 4} 17 L${x} ${17 + l} L${x + 4} 17 Z`, ramp(ctx, 0, 16, 0, 30, "#ffffff", "#8fd0f5"), 1.8);
    for (let i = 0; i < 3; i++) at(ctx, 19, -17, 1, (i * Math.PI) / 3, () => stroke(ctx, "M0 -9 V9 M-3 -7 L0 -4.4 L3 -7 M-3 7 L0 4.4 L3 7", "#ffffff", 1.7, i ? 0 : 1.8));
  },
  turbo_reel: (ctx) => at(ctx, 1, 0, 1.12, 0.72, () => {
    // A rocket
    flame(ctx, 0, 21, 0.72, Math.PI);
    for (const s of [-1, 1]) shape(ctx, `M${s * 7} 3 L${s * 16} 13 L${s * 14} 18 L${s * 6} 13 Z`, RED[1], 2.2);
    shape(ctx, "M0 -26 Q11 -15 9 13 H-9 Q-11 -15 0 -26 Z", ramp(ctx, -9, 0, 9, 0, "#ffffff", "#dfe6ea", "#98a5ad"), 2.4);
    shape(ctx, "M0 -26 Q6 -20 8 -11.5 H-8 Q-6 -20 0 -26 Z", RED[1], 1.8);
    solid(ctx, oval(0, -3, 4.6, 4.6), BLUE[1], 2);
    glint(ctx, -1.5, -4.6, 1.5, 1);
  }),
  gold_rush: (ctx) => {
    nugget(ctx, -13, 9, 12, 2);
    nugget(ctx, 11, 10, 11, 6);
    nugget(ctx, -1, -6, 14, 9);
    tag(ctx, "x2", "#fff6bd", 14, 19);
    sparkle(ctx, -8, -14, 8);
  },
  detonator: (ctx) => {
    stroke(ctx, "M0 0 V-18", STEEL[1], 4.6);
    stroke(ctx, "M-13 -20 H13", RED[1], 6);
    solid(ctx, rounded(-19, -2, 38, 25, 3), ramp(ctx, 0, -2, 0, 23, ...WOOD), 2.6);
    for (const x of [-17, 11]) solid(ctx, rounded(x, -2, 6, 25, 1), "#59656d", 1.4);
    letters(ctx, "TNT", 0, 11, 11, "#ffe27a", LINE, 3);
    stroke(ctx, "M19 16 Q27 16 27 27", "#ffcf4a", 1.8, 1.4);
  },
  sandworm: (ctx) => at(ctx, 0, 0, 1.18, 0.1, () => {
    HEAD_ART.wormHead(ctx);
    HEAD_ART.wormTeeth(ctx);
  }),
  kraken: (ctx) => {
    // A tentacle rising out of the sea, curled around a nugget
    const curl: [number, number, number][] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = 2.5 + t * 5.6;
      const r = 26 - 19 * t;
      curl.push([3 + Math.cos(a) * r * 0.95, -1 + Math.sin(a) * r * 0.9, 9.4 - 6.6 * t]);
    }
    for (let i = 1; i <= 14; i++) curl.unshift([curl[0][0] + 0.4 + i * 0.1, curl[0][1] + 1.3, 9.4 + i * 0.2]);
    for (const [grow, style] of [[2.2, LINE], [0, "#b03a74"]] as const) {
      ctx.fillStyle = style;
      for (const [x, y, r] of curl) ctx.fill(oval(x, y, r + grow, r + grow));
    }
    ctx.fillStyle = "rgba(255,170,210,0.35)";
    for (const [x, y, r] of curl) ctx.fill(oval(x - r * 0.4, y - r * 0.4, r * 0.35, r * 0.35));
    for (let i = 18; i < curl.length - 6; i += 7) {
      const [x, y, r] = curl[i];
      const inward = Math.atan2(-1 - y, 3 - x);
      solid(ctx, oval(x + Math.cos(inward) * r * 0.6, y + Math.sin(inward) * r * 0.6, r * 0.36, r * 0.36), "#ffd0e2", 1);
    }
    shape(ctx, "M-31 21 Q-25 16 -19 21 T-7 21 T5 21 T17 21 T29 21 V31 H-31 Z", ramp(ctx, 0, 17, 0, 31, "#8fe0ff", "#2f86c9", "#174f8d"), 2.2);
  },
  black_hole: (ctx) => {
    glow(ctx, 0, 0, 30, "rgba(80,30,130,0.95)", 0.4);
    at(ctx, 0, 0, 0.78, 0, () => HEAD_ART.discOuter(ctx));
    at(ctx, 0, 0, 0.95, 0.6, () => HEAD_ART.discInner(ctx));
    ctx.globalCompositeOperation = "source-over";
    at(ctx, 0, 0, 1.02, 0, () => HEAD_ART.holeCore(ctx));
  },
  bore_drill: (ctx) => {
    at(ctx, 2, 8, 1.18, 0.5, () => {
      HEAD_ART.drillMotor(ctx);
      HEAD_ART.drillBit1(ctx);
    });
    for (const [x, y, r] of [[-20, 20, 4], [-8, 25, 3], [12, 24, 4]]) rock(ctx, x, y, r, 3 + r);
  },
  midas_claw: (ctx) => {
    claw(ctx, 0, -14, 1.5, 0.35, 0, GOLD_CLAW);
    nugget(ctx, 0, 18, 8.5);
    sparkle(ctx, 19, -16, 9);
  },
  phoenix: (ctx) => at(ctx, 0, -7, 0.74, Math.PI, () => {
    // Rising, as a phoenix should
    at(ctx, 0, -14, 0.56, 0, () => HEAD_ART.phoenixTail(ctx));
    at(ctx, 7, -10, 1.05, 0.1, () => HEAD_ART.phoenixWing(ctx));
    ctx.save();
    ctx.scale(-1, 1);
    at(ctx, 7, -10, 1.05, 0.1, () => HEAD_ART.phoenixWing(ctx));
    ctx.restore();
    HEAD_ART.phoenixBody(ctx);
  }),
  ricochet_hook: (ctx) => {
    solid(ctx, rounded(18, -28, 9, 56, 2), ramp(ctx, 18, 0, 27, 0, "#a99f92", "#5d544a"), 2.2);
    stroke(ctx, "M-18 -26 L15 -4 L-1 7", "#fff3d6", 2.6, 2);
    bang(ctx, 16, -4, 8, 8);
    claw(ctx, -7, 9, 0.8, 0.35, 1);
  },
  lead_line: (ctx) => {
    ctx.setLineDash([0.1, 7.4]);
    stroke(ctx, "M-19 -20 Q8 -16 15 9", "#ffffff", 4.2, 2);
    ctx.setLineDash([]);
    claw(ctx, -20, -22, 0.62, 0.3, -0.9);
    stroke(ctx, "M25 17 A9 9 0 1 1 7 17 A9 9 0 1 1 25 17", "#ff5a48", 2.6, 2);
    ctx.fillStyle = "#ff5a48";
    ctx.fill(oval(16, 17, 2.6, 2.6));
  },
  bounty_board: (ctx) => at(ctx, -26, -27, 1.28, 0, () => drawPoster(ctx)),
  lucky_seven: (ctx) => {
    solid(ctx, rounded(-22, -23, 44, 46, 7), slant(ctx, 0, 0, 26, GOLD), 2.6);
    solid(ctx, rounded(-16.5, -17.5, 33, 35, 4), "#fffdf2", 1.8);
    letters(ctx, "7", 0, 2, 38, ramp(ctx, 0, -16, 0, 18, ...RED), LINE, 4.5);
  },
  treasure_map: (ctx) => {
    shape(ctx, "M-25 -17 L-9 -22 L8 -17 L25 -22 V17 L8 22 L-9 17 L-25 22 Z", ramp(ctx, -25, -20, 25, 20, "#fbe9b8", "#e6c582", "#b9864a"), 2.4);
    ctx.strokeStyle = "rgba(110,66,26,0.45)";
    ctx.lineWidth = 1.4;
    ctx.stroke(new Path2D("M-9 -21 V17 M8 -17 V22"));
    ctx.setLineDash([4, 4]);
    stroke(ctx, "M-19 12 Q-13 -8 -2 -3 T11 -6", "#7a3b17", 2.2, 0);
    ctx.setLineDash([]);
    stroke(ctx, "M9 -2 L19 8 M19 -2 L9 8", "#e23b30", 3.6, 1.6);
  },
  rush_hour: (ctx) => {
    // An alarm clock going off
    for (const s of [-1, 1]) {
      stroke(ctx, `M${s * 11} 17 L${s * 15} 25`, STEEL[2], 3.4);
      at(ctx, s * 12, -16, 1, s * 0.55, () => shape(ctx, "M-8 2 Q-8 -8 0 -8 Q8 -8 8 2 Z", ramp(ctx, 0, -8, 0, 2, ...GOLD.slice(0, 3)), 2));
      stroke(ctx, `M${s * 25} -15 Q${s * 30} -8 ${s * 27} 0`, "#ffe27a", 2, 1.5);
    }
    clock(ctx, 0, 3, 18.5, RED, "#fff8e2", -0.52, 0);
  },
  buzzer_beater: (ctx) => {
    // A shot clock with a tenth of a second to go, and its lamp on
    glow(ctx, 0, -19, 22, "rgba(255,80,50,0.8)", 0.2);
    stroke(ctx, "M0 16 V27", STEEL[2], 5, 2.2);
    shape(ctx, "M-9 -13 Q-9 -26 0 -26 Q9 -26 9 -13 Z", ramp(ctx, 0, -26, 0, -13, ...RED), 2.2);
    glint(ctx, -4, -20, 1.6, 3, 0.4, 0.7);
    solid(ctx, rounded(-26, -14, 52, 33, 5), ramp(ctx, 0, -14, 0, 19, ...STEEL), 2.6);
    solid(ctx, rounded(-21, -9, 42, 23, 3), "#1d0606", 1.6);
    letters(ctx, "0.1", 0, 3, 21, "#ff6247", "#4a0d07", 2);
  },
  hourglass_sand: (ctx) => {
    rock(ctx, -8, -9, 14);
    ctx.setLineDash([0.1, 5]);
    stroke(ctx, "M-6 6 V20 M0 4 V22 M6 1 V20", "#f2c65a", 2.6, 1);
    ctx.setLineDash([]);
    shape(ctx, "M-19 26 Q-8 15 0 15 Q9 15 19 26 Z", ramp(ctx, 0, 15, 0, 26, "#ffe59a", "#d99a2e"), 2.2);
    clock(ctx, 16, -10, 11);
  },
  mole_sapper: (ctx) => {
    // Heave! A nugget on its way up
    speedLines(ctx, 12, 14, 17, 25);
    at(ctx, 4, 10, 1.05, 0.42, () => COMPANION_ART.sapperShovel(ctx));
    nugget(ctx, 17, -19, 8);
    at(ctx, -9, 24, 1.2, 0, () => COMPANION_ART.sapperBody(ctx));
  },
  mole_companion: (ctx) => at(ctx, -4, 21, 1.28, 0, () => COMPANION_ART.moleBody(ctx)),
  smelter: (ctx) => {
    // A brick furnace, gold running out
    shape(ctx, "M-20 24 V-4 Q-20 -14 -12 -16 V-26 H4 V-16 Q12 -14 12 -4 V24 Z", ramp(ctx, -20, 0, 12, 0, "#c9694a", "#99402b", "#662418"), 2.6);
    ctx.strokeStyle = "rgba(60,20,12,0.55)";
    ctx.lineWidth = 1.3;
    ctx.stroke(new Path2D("M-19 -8 H11 M-19 0 H11 M-12 -16 H4 M-8 -16 V-8 M3 -8 V0 M-14 -8 V0 M-4 -26 V-16"));
    shape(ctx, "M-13 24 V11 Q-13 3 -4 3 Q5 3 5 11 V24 Z", "#3a0f08", 2);
    flame(ctx, -4, 14, 0.62);
    stroke(ctx, "M5 19 Q14 18 15 23", "#ffcf3a", 4.4, 2);
    nugget(ctx, 20, 20, 7.5);
  },
  pickaxe_throw: (ctx) => {
    speedLines(ctx, -8, -12, 0.72, 15);
    at(ctx, 5, 5, 1.05, 0.25, () => drawPickaxe(ctx));
    for (const [x, y] of [[24, 8], [15, 25]]) rock(ctx, x, y, 3.6, x);
  },
  boomerang_line: (ctx) => {
    at(ctx, 1, 0, 1.12, 0.35, () => {
      shape(ctx, "M-23 15 Q-25 9 -20 7 Q-5 1 -3 -18 Q-2 -25 4 -23 Q10 -21 9 -14 Q6 11 -16 19 Q-21 20 -23 15 Z", ramp(ctx, -20, -20, 10, 18, ...WOOD), 2.6);
      stroke(ctx, "M-17 9.6 L-14 15.6 M-1 -15 L6 -13", "#ff5a48", 2.6, 0);
      stroke(ctx, "M-9 5 L-5 11", "#fff3d6", 2.2, 0);
    });
    stroke(ctx, "M24 8 Q21 22 6 26", "#ffffff", 2.4, 1.6);
    at(ctx, 4, 26.4, 0.5, -1.35, () => shape(ctx, "M0 -10 L10 4 L-10 4 Z", "#ffffff", 3.4));
  },
  serpentine_line: (ctx) => {
    stroke(ctx, "M-8 -29 Q20 -23 1 -13 T0 6", GREEN[1], 5, 2.4);
    claw(ctx, -2, 8, 0.85, 0.35);
  },
  pinball_claw: (ctx) => {
    stroke(ctx, "M-15 26 L-9 4 L8 -8 L-3 -26", "#ffffff", 2.2, 1.6);
    for (const [x, y, colors] of [[-16, -3, RED], [16, -14, BLUE]] as const) {
      solid(ctx, oval(x, y, 10, 10), slant(ctx, x, y, 10, STEEL), 2.2);
      solid(ctx, oval(x, y, 6.6, 6.6), slant(ctx, x, y, 7, colors), 1.4);
    }
    solid(ctx, oval(10, 15, 10.5, 10.5), slant(ctx, 10, 15, 10.5, ["#ffffff", "#c9d3d9", "#6a777f", "#2f383e"]), 2.4);
    glint(ctx, 6, 9.6, 3.2, 2, -0.7, 0.95);
  },
  orbiting_pebbles: (ctx) => {
    claw(ctx, 0, -11, 1.1, 0.35);
    at(ctx, 0, 1, 1, -0.35, () => stroke(ctx, new Path2D("M26 0 A26 11 0 1 1 -26 0 A26 11 0 1 1 26 0"), "rgba(255,243,214,0.85)", 1.8, 1.2));
    rock(ctx, -23, 9, 6, 4);
    rock(ctx, 22, -11, 5, 7);
    rock(ctx, 13, 13, 4.4, 11);
  },
  chain_hook: (ctx) => {
    nugget(ctx, -17, 14, 11, 4);
    nugget(ctx, 17, -14, 11, 7);
    for (const [x, y] of [[-6.5, 6.5], [6.5, -6.5]]) at(ctx, x, y, 1, Math.PI / 4, () => stroke(ctx, "M-3.4 -7 V7 A3.4 3.4 0 0 0 3.4 7 V-7 A3.4 3.4 0 0 0 -3.4 -7 Z", STEEL[1], 2.8, 1.8));
    at(ctx, 0, 0, 1, Math.PI / 4, () => stroke(ctx, "M0 -6 V6", STEEL[0], 3.4, 1.8));
  },
  phase_hook: (ctx) => {
    rock(ctx, 2, 7, 20);
    glow(ctx, 0, 0, 28, "rgba(120,220,255,0.5)", 0.2);
    ctx.globalAlpha = 0.45;
    claw(ctx, 0, -20, 1.25, 0.25);
    ctx.globalAlpha = 0.8;
    claw(ctx, 0, -8, 1.25, 0.25);
    ctx.globalAlpha = 1;
  },
  gravity_well: (ctx) => {
    // Space bent by a heavy nugget
    ctx.lineCap = "round";
    for (const [w, style] of [[4.2, LINE], [1.8, "#b88cff"]] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = style;
      for (const [y, rx, ry] of [[-12, 28, 9], [-6, 20, 6.4], [0, 13.5, 4.4], [6, 9, 3]]) ctx.stroke(oval(0, y, rx, ry));
      for (const s of [-1, -0.4, 0.4, 1]) ctx.stroke(new Path2D(`M${s * 27} -10 Q${s * 9} 0 ${s * 7} 14`));
    }
    nugget(ctx, 0, 14, 12);
  },
  blasting_cap: (ctx) => {
    solid(ctx, oval(-2, 7, 18, 18), slant(ctx, -2, 7, 18, ["#7d8a93", "#38434b", "#12181c"]), 2.6);
    at(ctx, 8, -8, 1, 0.65, () => solid(ctx, rounded(-6, -7, 12, 8, 2), STEEL[2], 2.2));
    glint(ctx, -9, -1, 5, 2.8, -0.7, 0.75);
    fuse(ctx, 12, -14, 21, -21);
  },
  lodestone_core: (ctx) => {
    for (const a of [0.5, 2.6, 4.6]) {
      at(ctx, 0, 0, 1, a, () => stroke(ctx, "M0 -13 V-17", "#8fe0ff", 2.2, 1.4));
      nugget(ctx, Math.sin(a) * 23, -Math.cos(a) * 23, 5.4, a * 9);
    }
    glow(ctx, 0, 0, 24, "rgba(80,180,255,0.75)", 0.3);
    shape(ctx, "M-3 -13 L8 -11 L13 -1 L8 11 L-4 13 L-13 5 L-11 -7 Z", ramp(ctx, -12, -12, 12, 12, "#6b7f96", "#33425a", "#161d2c"), 2.4);
    solid(ctx, oval(0, 0, 5.6, 5.6), slant(ctx, 0, 0, 6, ["#ffffff", "#8fe0ff", "#2e8dff"]), 1.6);
  },
  alchemists_touch: (ctx) => {
    shape(ctx, "M-5 -22 H5 V-9 Q21 0 21 11 Q21 25 0 25 Q-21 25 -21 11 Q-21 0 -5 -9 Z", "rgba(222,244,252,0.95)", 2.6);
    ctx.fillStyle = ramp(ctx, -18, 0, 18, 0, "#ffd23e", "#ff9ad0", "#a65fe0");
    ctx.fill(new Path2D("M-18.6 7 Q-9 2 0 7 T18.6 7 Q20 23 0 23 Q-20 23 -18.6 7 Z"));
    for (const [x, y, r] of [[-7, 14, 2.6], [3, 17, 1.8], [9, 11, 2.2]]) glint(ctx, x, y, r, r, 0, 0.7);
    solid(ctx, rounded(-7, -27, 14, 7, 2), ramp(ctx, -7, 0, 7, 0, ...WOOD), 2.2);
    glint(ctx, -13, 3, 2, 5, 0.6, 0.85);
    sparkle(ctx, 14, -17, 9);
  },
  safety_net: (ctx) => {
    // An empty claw, sprung back up out of a net
    stroke(ctx, "M-27 6 Q-22 24 0 26 Q22 24 27 6 M-27 6 Q0 19 27 6", "#e9d3a4", 2.8, 2);
    ctx.save();
    ctx.clip(new Path2D("M-27 6 Q0 19 27 6 Q22 24 0 26 Q-22 24 -27 6 Z"));
    ctx.strokeStyle = "#e9d3a4";
    ctx.lineWidth = 1.7;
    for (let x = -34; x < 40; x += 8) ctx.stroke(new Path2D(`M${x} 2 l22 28 M${x} 2 l-22 28`));
    ctx.restore();
    for (const s of [-1, 1]) solid(ctx, oval(s * 27, 6, 3.4, 3.4), slant(ctx, s * 27, 6, 3.4, STEEL), 1.8);
    rope(ctx, "M0 -31 V-20");
    claw(ctx, 0, -19, 1.05, 0.62);
    for (const s of [-1, 1]) arrow(ctx, s * 21, -11, 0.62, 0);
  },
  magpie: (ctx) => at(ctx, -2, 8, 0.86, -0.12, () => {
    at(ctx, 4, -6, 1, 0.95, () => COMPANION_ART.magpieWing(ctx));
    COMPANION_ART.magpieBody(ctx);
    at(ctx, 4, -6, 1, 0.55, () => COMPANION_ART.magpieWing(ctx));
    nugget(ctx, 31, -2, 8, 6);
  }),
  pack_mule: (ctx) => at(ctx, -7, 21, 0.94, 0, () => {
    at(ctx, 5, -36, 1.05, 0.12, () => COMPANION_ART.muleEar(ctx));
    COMPANION_ART.muleHead(ctx);
    at(ctx, 0, -35, 1.05, -0.3, () => COMPANION_ART.muleEar(ctx));
    stroke(ctx, "M-13 6 Q0 12 14 5", "#d8b079", 4.4, 2);
  }),
  sandstone: (ctx) => {
    drawSandstone(ctx, -3, -3, 21, "#cbb497", seeded(9));
    for (const [x, y, r] of [[17, 17, 5], [8, 23, 3.4], [23, 9, 2.8], [24, 23, 2.4], [-9, 24, 2.6]]) solid(ctx, oval(x, y, r, r * 0.85), "#c6ab8a", 1.6);
  },
  mixed_bag: (ctx) => {
    drawDiamond(ctx, -10, -15, 10, "#9ff3ff");
    nugget(ctx, 9, -14, 9.5, 5);
    rock(ctx, 0, -20, 8, 7);
    shape(ctx, "M-13 -9 Q0 -5 13 -9 Q27 8 21 19 Q16 27 0 27 Q-16 27 -21 19 Q-27 8 -13 -9 Z", ramp(ctx, -18, -8, 18, 26, "#e0bd86", "#b98a50", "#7b552a"), 2.6);
    stroke(ctx, "M-13 -7 Q0 -2 13 -7", RED[1], 3.4, 2);
    letters(ctx, "3", 0, 12, 22, "#ffe27a", LINE, 5);
  },
  deep_diver: (ctx) => {
    // A brass diving helmet, bubbles rising
    for (const [x, y, r] of [[22, -14, 4], [26, -24, 2.8], [17, -25, 2.2]]) {
      solid(ctx, oval(x, y, r, r), "#c9f1ff", 1.6);
      glint(ctx, x - r * 0.3, y - r * 0.35, r * 0.3, r * 0.2);
    }
    shape(ctx, "M-24 26 Q-23 13 -12 12 H12 Q23 13 24 26 Z", ramp(ctx, -22, 0, 22, 0, ...COPPER), 2.6);
    solid(ctx, oval(-1, -3, 19.5, 19), slant(ctx, -1, -3, 20, COPPER), 2.6);
    for (const x of [-15, -5, 5, 15]) solid(ctx, oval(x, 18.5, 1.9, 1.9), "#ffe2bf", 1);
    solid(ctx, oval(-1, -2, 12.6, 12.2), slant(ctx, -1, -2, 13, GOLD), 2);
    solid(ctx, oval(-1, -2, 8.8, 8.4), slant(ctx, -1, -2, 9, ["#bdf1ff", "#2f8fc4", "#0d3a63"]), 1.6);
    glint(ctx, -4.4, -5.4, 2.6, 1.7, -0.7, 0.9);
    solid(ctx, rounded(-6, -27, 10, 7, 2), ramp(ctx, -6, 0, 4, 0, ...GOLD), 2);
  },
  gamblers_coin: (ctx) => {
    at(ctx, 9, 9, 1, 0.24, () => at(ctx, -48 * 0.4, -48 * 0.4, 0.4, 0, () => drawFlipCoin(ctx, "tails")));
    at(ctx, -5, -5, 1, -0.12, () => at(ctx, -48 * 0.5, -48 * 0.5, 0.5, 0, () => drawFlipCoin(ctx, "heads")));
  },
  steady_hands: (ctx) => {
    // An open hand, perfectly still, over a level with its bubble in the middle
    shape(ctx, "M-15 20 Q-18 9 -20 0 Q-21 -5 -17 -5 Q-14 -5 -12 1 L-11 3 L-12.5 -16 Q-12.5 -20.5 -9 -20.5 Q-5.8 -20.5 -5.4 -16 L-4.6 -4 L-3.6 -22 Q-3.2 -26 0 -26 Q3.4 -26 3.5 -22 L3.7 -4 L6.4 -19 Q7.2 -23 10.4 -22.4 Q13.4 -21.8 13 -17.6 L11 -1 L14.4 -10 Q16 -13.6 18.8 -12.4 Q21.4 -11.2 20.4 -7.4 L15 11 Q13 17 11 20 Z", ramp(ctx, -18, -20, 16, 20, "#ffe0b8", "#f3b47c", "#c67f4a"), 2.6);
    stroke(ctx, "M-6 8 Q2 3 9 6", "#a9653a", 1.6);
    const level = new Path2D();
    level.roundRect(-26, 15, 52, 12, 3.4);
    solid(ctx, level, ramp(ctx, 0, 15, 0, 27, "#ffe27a", "#f0a51f", "#a8660a"), 2.6);
    const tube = new Path2D();
    tube.roundRect(-13, 17.6, 26, 6.8, 3.2);
    solid(ctx, tube, ramp(ctx, 0, 17, 0, 25, "#d8ff9a", "#86cc3c"), 1.8);
    solid(ctx, oval(0, 21, 4, 2.6), "#f7ffe8", 1.1);
    stroke(ctx, "M-6.6 18 V24 M6.6 18 V24", "#2f4a12", 1.3);
  },
  harpoon_gun: (ctx) => {
    // The harpoon leaves the gun, and there's a rock with a hole where it went through
    at(ctx, 0, 0, 1, -0.78, () => {
      const barrel = new Path2D("M-7.6 -31 Q-7.6 -35 0 -35 Q7.6 -35 7.6 -31 L6.6 -14 H-6.6 Z");
      solid(ctx, barrel, ramp(ctx, -8, 0, 8, 0, "#8a5204", "#ffe48a", "#d9940f", "#7a4703"), 2.6);
      const muzzle = new Path2D();
      muzzle.roundRect(-9.4, -16, 18.8, 6, 2.2);
      solid(ctx, muzzle, ramp(ctx, -9, 0, 9, 0, "#8a5204", "#ffe48a", "#d9940f", "#7a4703"), 2.4);
      stroke(ctx, "M0 -10 V14", WOOD[1], 4.6, 2.2);
      shape(ctx, "M0 34 L10 15 L15 6 L4 12 H-4 L-15 6 L-10 15 Z", ramp(ctx, -12, 6, 12, 26, ...STEEL), 2.6);
      stroke(ctx, "M-1.6 27 L-8.6 14.6", "#ffffff", 1.6);
      stroke(ctx, "M-13 -7 V4 M13 -7 V4", "#ffe082", 2.4, 1.4);
    });
  },
  handbrake: (ctx) => {
    // A brake lever, pulled, and a shoe that bites the wheel
    solid(ctx, oval(9, 9, 17, 17), slant(ctx, 9, 9, 17, STEEL), 2.6);
    solid(ctx, oval(9, 9, 10.6, 10.6), slant(ctx, 9, 9, 11, WOOD), 1.8);
    solid(ctx, oval(9, 9, 3.4, 3.4), STEEL[0], 1.6);
    stroke(ctx, "M-13 24 Q-12 5 1 -9", "#c9332b", 6, 2.4);
    stroke(ctx, "M-13 22 L-21 -14", STEEL[1], 5, 2.4);
    solid(ctx, oval(-21.5, -18, 6.4, 6.4), slant(ctx, -21.5, -18, 6.4, RED), 2.4);
    glint(ctx, -23.5, -20.4, 2, 1.3, -0.7, 0.8);
    solid(ctx, oval(-13, 23, 4, 4), slant(ctx, -13, 23, 4, GOLD), 2);
    for (const [x, y] of [[4, -16], [13, -19], [21, -14]]) star(ctx, x, y, 4.4);
  },
  special_delivery: (ctx) => {
    // Three kegs on their way, the last one in front
    speedLines(ctx, -27, -13, -6, 7);
    for (const [x, y, r, turn] of [[-13, 9, 10, -0.5], [13, 11, 10, 0.4], [1, -2, 14, -0.12]]) at(ctx, x, y, 1, turn, () => drawKeg(ctx, 0, 0, r));
  },
  lucky_dip: (ctx) => {
    // A wheel of fortune, still turning
    const [y, r] = [4, 23];
    solid(ctx, oval(0, y, r, r), slant(ctx, 0, y, r, GOLD), 2.6);
    const wheel = r * 0.8;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      const slice = new Path2D();
      slice.moveTo(0, y);
      slice.arc(0, y, wheel, a, a + Math.PI / 4);
      slice.closePath();
      ctx.fillStyle = k % 2 ? "#fff3d2" : k % 4 ? "#2f8fd0" : "#d8362b";
      ctx.fill(slice);
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.1;
      ctx.stroke(slice);
      glint(ctx, Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, 1.7, 1.7, 0, 0.95);
    }
    solid(ctx, oval(0, y, 10.5, 10.5), slant(ctx, 0, y, 10.5, WOOD), 2.2);
    letters(ctx, "?", 0, y + 0.8, 18, "#ffe27a", LINE, 3.6);
    shape(ctx, "M-7 -28 H7 L0 -13 Z", "#ff5a48", 2.4);
  },
  seismograph: (ctx) => {
    // A roll of paper on a drum, and a needle that has just had a fright
    solid(ctx, rounded(-25, 14, 50, 11, 3), ramp(ctx, 0, 14, 0, 25, ...WOOD), 2.4);
    solid(ctx, rounded(-21, -15, 42, 29, 4), ramp(ctx, 0, -15, 0, 14, "#fffdf0", "#f3e4bd", "#c9ae78"), 2.4);
    for (const x of [-21, 17]) solid(ctx, rounded(x, -18, 5, 34, 2), ramp(ctx, x, 0, x + 5, 0, ...GOLD), 1.8);
    for (const y of [-7, 0, 7]) stroke(ctx, `M-15 ${y} H16`, "rgba(120,90,50,0.35)", 0.9, 0);
    stroke(ctx, "M-15 0 H-9 L-7 -5 L-4 7 L-1 -12 L3 12 L6 -7 L9 4 L11 0 H16", "#d8261a", 2.3, 0);
    stroke(ctx, "M24 -25 L10 1", STEEL[1], 3.4, 2);
    solid(ctx, oval(24, -25, 3.6, 3.6), slant(ctx, 24, -25, 3.6, RED), 1.8);
  },
  pact_of_echoes: (ctx) => {
    // A hand of three cards, and a fourth that is still an echo
    const card = (x: number, y: number, turn: number, colors: readonly [string, string, string]) =>
      at(ctx, x, y, 1, turn, () => {
        solid(ctx, rounded(-9, -14, 18, 28, 3.4), ramp(ctx, -9, -14, 9, 14, ...colors), 2.4);
        star(ctx, 0, 0, 5.4);
      });
    glow(ctx, 14, -4, 24, "rgba(185,120,255,0.75)", 0.2);
    for (const r of [15, 20.5]) stroke(ctx, new Path2D(`M${14 + r * 0.72} ${-6 - r * 0.72} A${r} ${r} 0 0 1 ${14 + r} ${2 + r * 0.42}`), "#c99bff", 2.2, 1.4);
    ctx.globalAlpha = 0.62;
    card(14, 0, 0.42, VIOLET);
    ctx.globalAlpha = 1;
    card(-17, 4, -0.42, WOOD);
    card(-7.5, 0.5, -0.14, WOOD);
    card(3, 0, 0.14, WOOD);
  },
  echo_grab: (ctx) => {
    for (const [i, alpha] of [[2, 0.3], [1, 0.55], [0, 1]]) {
      ctx.globalAlpha = alpha;
      nugget(ctx, -9 + i * 12, 6 - i * 7, 15, 3);
    }
    ctx.globalAlpha = 1;
  },
  leech_line: (ctx) => {
    clock(ctx, -5, -4, 20, GREEN);
    drawDiamond(ctx, 14, 13, 12, "#9ff3ff");
  },
  static_charge: (ctx) => {
    glow(ctx, 0, 0, 30, "rgba(80,170,255,0.75)", 0.25);
    stroke(ctx, "M21 0 A21 21 0 1 1 -21 0 A21 21 0 1 1 21 0", "#7fd0ff", 2.6, 2);
    lightning(ctx, 0, 0, 1.05);
  },
  chain_lightning: (ctx) => {
    glow(ctx, 0, 0, 27, "rgba(80,170,255,0.6)", 0.15);
    drawGem(ctx, -17, 15, 11, "#e5307f", 6);
    drawDiamond(ctx, 17, -14, 12.5, "#9ff3ff");
    at(ctx, 0, 0, 1, 0.75, () => lightning(ctx, 0, 0, 0.72));
  },
  storm_cloud: (ctx) => {
    lightning(ctx, -4, 15, 0.62, 0.12);
    lightning(ctx, 13, 13, 0.42, -0.1);
    at(ctx, -0.5, -8, 0.62, 0, () => COMPANION_ART.cloudStormy(ctx));
  },
  dynamo: (ctx) => {
    glow(ctx, 0, -2, 30, "rgba(80,170,255,0.6)", 0.2);
    // A drum wound with copper wire between two poles
    for (const s of [-1, 1]) shape(ctx, `M${s * 12} -20 H${s * 26} V18 H${s * 12} Q${s * 20} -1 ${s * 12} -20 Z`, ramp(ctx, s * 12, 0, s * 26, 0, ...(s < 0 ? RED : BLUE)), 2.4);
    solid(ctx, oval(0, -1, 15, 15), slant(ctx, 0, -1, 15, STEEL), 2.6);
    ctx.strokeStyle = COPPER[2];
    ctx.lineWidth = 3;
    for (const dx of [-7, 0, 7]) ctx.stroke(new Path2D(`M${dx - 2} ${-14 + Math.abs(dx) * 0.35} Q${dx + 3} -1 ${dx - 2} ${12 - Math.abs(dx) * 0.35}`));
    shape(ctx, "M-25 25 L-20 17 H20 L25 25 Z", ramp(ctx, 0, 17, 0, 25, ...WOOD), 2.4);
    lightning(ctx, 1, -2, 0.74);
  },
  thunderbolt: (ctx) => {
    claw(ctx, -13, -21, 0.95, 0.35, -0.6);
    for (const [x, y, r] of [[25, -6, 4.4], [-12, 13, 4.8], [20, 25, 5.4], [-2, 25, 3.8]]) rock(ctx, x, y, r, x + 40);
    glow(ctx, 7, 7, 22, "rgba(80,170,255,0.75)", 0.2);
    lightning(ctx, 6, 3, 1.02, -0.5);
  },
  prism_claw: (ctx) => {
    stroke(ctx, "M-30 6 L-8 1", "#ffffff", 3, 1.6);
    ["#ff5a48", "#ffb02e", "#ffe94a", "#6fd44a", "#4aa8ee", "#a65fe0"].forEach((color, i) => stroke(ctx, `M8 ${-1 + i * 1.4} L30 ${-5 + i * 4.4}`, color, 3.6, 0));
    shape(ctx, "M0 -23 L22 17 H-22 Z", ramp(ctx, -16, 0, 16, 10, "rgba(255,255,255,0.95)", "rgba(178,226,250,0.88)", "rgba(110,160,220,0.88)"), 2.6);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fill(new Path2D("M0 -18 L-3 10 L-17 14 Z"));
  },
  coin_fountain: (ctx) => {
    for (const s of [-1, 1]) stroke(ctx, `M0 8 Q${s * 3} -22 ${s * 17} -7`, "#ffdf6e", 2.6, 1.6);
    stroke(ctx, "M0 8 V-13", "#ffdf6e", 2.6, 1.6);
    nugget(ctx, 0, -19, 7, 2);
    nugget(ctx, -19, -4, 6, 5);
    nugget(ctx, 19, -4, 6, 8);
    shape(ctx, "M-22 7 H22 Q20 18 6 18 L9 25 H-9 L-6 18 Q-20 18 -22 7 Z", ramp(ctx, -20, 0, 20, 0, "#e4ded3", "#aaa294", "#6d6559"), 2.4);
  },
  greedy_gut: (ctx) => {
    // A round glutton with its mouth open for a coin
    for (const s of [-1, 1]) shape(ctx, `M${s * 9} -15 L${s * 17} -26 L${s * 18} -11 Z`, "#6d3a9c", 2.2);
    solid(ctx, oval(0, 4, 23, 21), slant(ctx, 0, 4, 23, VIOLET), 2.6);
    shape(ctx, "M-17 3 Q0 -2 17 3 Q15 21 0 21 Q-15 21 -17 3 Z", "#4a0c22", 2);
    coin(ctx, 0, 10, 8.6);
    for (const x of [-12, -4, 4, 12]) shape(ctx, `M${x - 3.4} ${1.4 - Math.abs(x) * -0.06} h6.8 l-3.4 6 Z`, "#fffdf2", 1.1);
    for (const s of [-1, 1]) {
      solid(ctx, oval(s * 7, -9, 4.6, 4.6), "#ffffff", 1.6);
      ctx.fillStyle = LINE;
      ctx.fill(oval(s * 6.4, -7.6, 2.1, 2.1));
    }
  },
  momentum: (ctx) => {
    // A winch turning so fast that it trails fire
    glow(ctx, 4, 2, 28, "rgba(255,140,40,0.7)", 0.2);
    for (const [x, y, scale, turn] of [[-6, -8, 0.72, -1.15], [-6, 15, 0.72, -1.95], [-8, 3, 0.95, -1.57]]) flame(ctx, x, y, scale, turn);
    winch(ctx, 8, 4, 17);
  },
  hot_streak: (ctx) => {
    flame(ctx, 0, 5, 1.35);
    letters(ctx, "3", 0, 13, 23, "#ffffff", "#8f1d0a", 5);
  },
  tithe_shrine: (ctx) => {
    glow(ctx, 0, 6, 26, "rgba(255,224,130,0.6)", 0.2);
    for (const x of [-18, 10]) solid(ctx, rounded(x, -9, 8, 28, 1.6), ramp(ctx, x, 0, x + 8, 0, "#fffaf0", "#d9cfbd", "#978c78"), 2);
    shape(ctx, "M-25 -8 L0 -26 L25 -8 Z", ramp(ctx, 0, -26, 0, -8, "#fff6dc", "#d9c08a", "#a57f3c"), 2.4);
    solid(ctx, rounded(-25, 18, 50, 7, 2), ramp(ctx, 0, 18, 0, 25, "#efe6d4", "#978c78"), 2.2);
    coin(ctx, 0, 7, 9.5);
    ctx.fillStyle = "#c9332b";
    ctx.fill(oval(0, -14, 3, 3));
  },
  crit_cascade: (ctx) => {
    cycle(ctx, 0, 0, 22, BLUE);
    star(ctx, 0, 0, 14.5);
  },
  knockout_coin: (ctx) => {
    rock(ctx, 14, 8, 15);
    bang(ctx, 2, -1, 14, 9);
    coin(ctx, -8, -8, 13);
    speedLines(ctx, -20, -17, 0.62, 9);
  },
  rock_golem: (ctx) => at(ctx, 0, 13, 1.12, 0, () => {
    at(ctx, -15, -19, 1, 0.35, () => COMPANION_ART.golemArm(ctx));
    at(ctx, -6, -1, 1, 0, () => COMPANION_ART.golemLeg(ctx));
    at(ctx, 7, -1, 1, 0, () => COMPANION_ART.golemLeg(ctx));
    COMPANION_ART.golemBody(ctx);
    at(ctx, 16, -18, 1, -0.35, () => COMPANION_ART.golemArm(ctx));
  }),
  mimic_pup: (ctx) => at(ctx, 0, 20, 1.3, 0, () => COMPANION_ART.pupOpen(ctx)),
  golden_soil: (ctx) => {
    // A speck, a nugget, a lump: the earth does the rest
    glow(ctx, 9, -6, 27, "rgba(255,214,80,0.75)", 0.2);
    nugget(ctx, 10, -5, 15, 3);
    shape(ctx, "M-28 26 Q-28 9 -17 9 Q-8 3 0 8 Q12 3 20 8 Q28 10 28 26 Z", ramp(ctx, 0, 4, 0, 26, "#b0753f", "#7d4c25", "#4c2a12"), 2.4);
    nugget(ctx, -20, 5, 5, 7);
    nugget(ctx, -8, 1, 8, 11);
    ctx.fillStyle = "#ffe08a";
    for (const [x, y, r] of [[-15, 18, 1.7], [-3, 15, 1.3], [6, 20, 1.9], [17, 16, 1.5]]) ctx.fill(oval(x, y, r, r));
  },
  gold_rain_totem: (ctx) => {
    for (const [x, y, r] of [[-14, 11, 5.4], [1, 20, 6.4], [15, 9, 5]]) {
      stroke(ctx, `M${x} ${y - 9} V${y - 14}`, "#ffe27a", 1.8, 1.2);
      nugget(ctx, x, y, r, x + 20);
    }
    shape(ctx, "M-18 -2 Q-28 -3 -26 -12 Q-24 -19 -16 -18 Q-12 -28 0 -26 Q8 -27 12 -20 Q24 -22 26 -12 Q27 -3 17 -2 Z", ramp(ctx, 0, -26, 0, -2, "#fffdf2", "#f3dc98", "#c99a3a"), 2.4);
  },
  crystal_garden: (ctx) => {
    drawCrystalCluster(ctx, 0, -5, 17, "#7ce3d4");
    shape(ctx, "M-17 10 H17 L12 26 H-12 Z", ramp(ctx, -16, 0, 16, 0, "#e08a56", "#b05a2c", "#743312"), 2.4);
    solid(ctx, rounded(-20, 6, 40, 7, 2), ramp(ctx, -20, 0, 20, 0, "#f0a070", "#b05a2c"), 2.2);
  },
  snake_charmer: (ctx) => {
    // A snake rising out of its basket to the flute
    stroke(ctx, "M-2 12 Q-16 5 -4 -3 T-7 -17", GREEN[1], 7, 2.4);
    solid(ctx, oval(-10, -19, 7.4, 5.4, 0.2), slant(ctx, -10, -19, 7, GREEN), 2.2);
    ctx.fillStyle = LINE;
    ctx.fill(oval(-12.5, -20.6, 1.3, 1.7));
    stroke(ctx, "M-17 -18 l-6 1 m0 0 l-3 -2 m3 2 l-2 3", "#ff5a48", 1.3, 0);
    shape(ctx, "M-19 9 H15 L11 26 H-15 Z", ramp(ctx, 0, 9, 0, 26, "#e6b36e", "#a56f38"), 2.4);
    ctx.strokeStyle = "rgba(80,44,14,0.6)";
    ctx.lineWidth = 1.4;
    ctx.stroke(new Path2D("M-17 14 H13 M-16 20 H12 M-10 9 L-8 26 M-1 9 V26 M8 9 L6 26"));
    at(ctx, 16, -8, 1, 0.5, () => {
      solid(ctx, rounded(-2.8, -18, 5.6, 34, 2), ramp(ctx, -3, 0, 3, 0, ...WOOD), 2);
      solid(ctx, oval(0, -6, 5.4, 6.4), ramp(ctx, -5, 0, 5, 0, ...WOOD), 2);
      ctx.fillStyle = LINE;
      for (const y of [4, 8, 12]) ctx.fill(oval(0, y, 1.1, 1.1));
    });
  },
  family_heirloom: (ctx) => {
    ctx.setLineDash([0.1, 4.6]);
    stroke(ctx, "M-9 -9 Q-22 -28 0 -28 Q22 -28 9 -9", GOLD[1], 3, 1.4);
    ctx.setLineDash([]);
    solid(ctx, oval(0, 7, 18, 19), slant(ctx, 0, 7, 19, GOLD), 2.6);
    solid(ctx, oval(0, 7, 12.6, 13.6), "#fff3d6", 1.6);
    shape(ctx, "M0 17 C-13 7 -8 -2 -3 -1 Q-0.6 -0.6 0 2 Q0.6 -0.6 3 -1 C8 -2 13 7 0 17 Z", ramp(ctx, 0, -1, 0, 17, ...RED), 1.8);
    glint(ctx, -12, -4, 4, 2, -0.8, 0.8);
  },
  jackpot_bell: (ctx) => {
    solid(ctx, oval(0, 20, 5.6, 5.6), GOLD[3], 2.2);
    shape(ctx, "M0 -23 Q15 -22 15 -4 Q15 11 23 17 Q0 23 -23 17 Q-15 11 -15 -4 Q-15 -22 0 -23 Z", ramp(ctx, -16, 0, 18, 0, "#fff3a8", "#ffd343", "#e39a12", "#9a5c04"), 2.6);
    solid(ctx, oval(0, -25, 3.6, 3.6), GOLD[2], 2);
    glint(ctx, -8, -6, 2, 9, 0.12, 0.75);
    for (const s of [-1, 1]) stroke(ctx, `M${s * 21} -16 Q${s * 27} -8 ${s * 25} 2`, "#fff3d6", 2.2, 1.5);
  },
  scrap_baron: (ctx) => {
    gear(ctx, -8, -8, 18, ["#e6c9a8", "#a9825c", "#6d4c30", "#3f2a18"]);
    gear(ctx, 14, -14, 10, STEEL, 7);
    for (const [x, y] of [[-8, 20], [10, 20], [1, 11]]) shape(ctx, `M${x - 9} ${y + 5} L${x - 6} ${y - 4} H${x + 6} L${x + 9} ${y + 5} Z`, ramp(ctx, 0, y - 4, 0, y + 5, ...GOLD.slice(0, 3)), 2);
  },
};

const TRINKETS: Record<string, Draw> = {
  insurance_policy: (ctx) => {
    // A signed paper with a wax seal, and an umbrella over it
    at(ctx, 1, 9, 1, -0.1, () => {
      solid(ctx, rounded(-17, -14, 34, 31, 2.5), ramp(ctx, 0, -14, 0, 17, "#fffbe8", "#f0dfb4"), 2.4);
      ctx.strokeStyle = "rgba(96,66,34,0.7)";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.stroke(new Path2D("M-11 1 H11 M-11 5.6 H7 M-11 10.2 H2"));
      star(ctx, 11, 12, 7.4, RED);
    });
    stroke(ctx, "M0 -12 V7", STEEL[1], 2.6, 1.8);
    shape(ctx, "M-26 -7 Q-24 -29 0 -30 Q24 -29 26 -7 Q21 -12 15.5 -7.4 Q11 -12.4 5.4 -7.8 Q0 -13 -5.4 -7.8 Q-11 -12.4 -15.5 -7.4 Q-21 -12 -26 -7 Z", ramp(ctx, -22, -28, 22, -6, "#8fd98a", "#3f9b52", "#1e5a34"), 2.5);
    ctx.strokeStyle = "rgba(10,50,20,0.55)";
    ctx.lineWidth = 1.6;
    ctx.stroke(new Path2D("M0 -29 Q-9 -19 -5.4 -9 M0 -29 Q9 -19 5.4 -9"));
    glint(ctx, -14, -21, 5, 2, -0.7, 0.45);
  },
  skeleton_key: (ctx) => at(ctx, 0, 0, 1.06, 0.72, () => {
    // Its handle is a skull
    solid(ctx, rounded(-2.8, -4, 5.6, 31, 2), ramp(ctx, -3, 0, 3, 0, ...GOLD.slice(0, 3)), 2.4);
    shape(ctx, "M2 15 H12 V19 H9 V21.6 H12 V26 H2 Z", ramp(ctx, 2, 0, 12, 0, ...GOLD.slice(1)), 2.2);
    solid(ctx, rounded(-6, -7, 12, 5.6, 2), GOLD[2], 2);
    shape(ctx, "M-13 -17 Q-13 -30 0 -30 Q13 -30 13 -17 Q12.6 -12 8 -11 L7.4 -6 H-7.4 L-8 -11 Q-12.6 -12 -13 -17 Z", ramp(ctx, -10, -30, 10, -6, "#fffdf0", "#efe0b8", "#bfa36a"), 2.5);
    ctx.fillStyle = LINE;
    for (const s of [-1, 1]) ctx.fill(oval(s * 5.4, -18, 3.6, 4));
    ctx.fill(new Path2D("M0 -14.6 L2 -11 H-2 Z"));
    ctx.fillStyle = "#ff5a48";
    for (const s of [-1, 1]) ctx.fill(oval(s * 5.4 + 0.6, -18, 1.3, 1.5));
  }),
  lucky_charm: (ctx) => {
    // A horseshoe
    stroke(ctx, "M-12 21 Q-23 -21 0 -21 Q23 -21 12 21", ramp(ctx, -18, -20, 18, 20, ...STEEL), 10, 2.6);
    ctx.fillStyle = LINE;
    for (const [x, y] of [[-15.4, 6], [-14.6, -7], [-6, -19], [6, -19], [14.6, -7], [15.4, 6]]) ctx.fill(oval(x, y, 1.7, 1.7));
    star(ctx, 0, 6, 9);
  },
  leather_gloves: (ctx) => glove(ctx, 2, 1, 1.2, 0.12, ["#e2ab6c", "#b0733a", "#744419"], ["#7a4a22", "#4d2b10"]),
  miners_lamp: (ctx) => {
    glow(ctx, 0, 4, 28, "rgba(255,214,110,0.8)", 0.25);
    stroke(ctx, "M-10 -14 Q-10 -26 0 -26 Q10 -26 10 -14", STEEL[2], 2.8);
    shape(ctx, "M-12 -14 H12 L9 -20 H-9 Z", ramp(ctx, -12, 0, 12, 0, ...COPPER), 2.2);
    solid(ctx, rounded(-12, -13, 24, 28, 5), ramp(ctx, 0, -12, 0, 15, "#fffbd8", "#ffd97a", "#f5a93a"), 2.4);
    flame(ctx, 0, 6, 0.55);
    stroke(ctx, "M-6 -12 V14 M6 -12 V14", STEEL[2], 1.6, 0);
    solid(ctx, rounded(-15, 14, 30, 9, 3), ramp(ctx, -15, 0, 15, 0, ...COPPER), 2.4);
  },
  copper_coin: (ctx) => coin(ctx, 0, 0, 23, COPPER, "¢"),
  rubber_band: (ctx) => {
    // On a slingshot
    stroke(ctx, "M0 26 V8 Q-14 5 -14 -13 M0 8 Q14 5 14 -13", WOOD[1], 6.4, 2.4);
    stroke(ctx, "M-14 -14 Q0 6 14 -14", "#f2607a", 4, 2);
    solid(ctx, rounded(-6, -8, 12, 7, 2.4), "#7a4a22", 1.8);
    nugget(ctx, 0, -9, 6);
    for (const x of [-14, 14]) solid(ctx, rounded(x - 4, -20, 8, 7, 2), "#f2607a", 2);
  },
  loose_change: (ctx) => {
    for (let i = 0; i < 3; i++) flatCoin(ctx, -10 + (i % 2), 20 - i * 6, 25, i === 1 ? COPPER : GOLD);
    for (let i = 0; i < 2; i++) flatCoin(ctx, 14, 20 - i * 6, 21, i ? STEEL : GOLD);
    coin(ctx, 3, -9, 13);
  },
  rock_hammer: (ctx) => {
    rock(ctx, 9, 15, 13);
    at(ctx, -3, -3, 1.05, 0.7, () => {
      solid(ctx, rounded(-3, -10, 6, 34, 2.4), ramp(ctx, -3, 0, 3, 0, ...WOOD), 2.2);
      shape(ctx, "M-15 -20 H9 Q18 -20 21 -11 Q14 -14 9 -10 H-15 Z", ramp(ctx, 0, -20, 0, -9, ...STEEL.slice(0, 3)), 2.4);
    });
    stroke(ctx, "M14 -8 L18 -13 M21 -2 L27 -5", "#ffe27a", 2.4, 1.6);
  },
  snake_boots: (ctx) => {
    for (const [x, dark] of [[-9, true], [6, false]] as const) {
      at(ctx, x, 0, 1, 0, () => {
        const leather = ramp(ctx, -8, 0, 12, 0, ...(dark ? ["#8f5a2c", "#6d411c", "#4a2a10"] : ["#d08a4a", "#a5642c", "#6d3c15"]));
        shape(ctx, "M-9 -22 H7 V6 Q20 8 20 18 V21 H-9 Z", leather, 2.4);
        solid(ctx, rounded(-10.5, 20, 32, 5, 2), "#3a2010", 1.8);
        solid(ctx, rounded(-10.5, -25, 19, 6.5, 2.6), GREEN[1], 2);
        ctx.strokeStyle = "rgba(255,225,170,0.65)";
        ctx.lineWidth = 1.4;
        if (!dark) ctx.stroke(new Path2D("M-5 -14 l4 4 l4 -4 M-5 -6 l4 4 l4 -4"));
      });
    }
  },
  miners_watch: (ctx) => {
    ctx.setLineDash([0.1, 5]);
    stroke(ctx, "M0 -22 Q14 -34 24 -20 Q28 -8 25 2", STEEL[1], 3, 1.4);
    ctx.setLineDash([]);
    solid(ctx, rounded(-4, -26, 8, 8, 2), STEEL[1], 2);
    clock(ctx, 0, 4, 20, STEEL, "#fff8e2", 2.2, 0.4);
  },
  magnet_ring: (ctx) => {
    stroke(ctx, "M16 9 A16 16 0 1 1 -16 9 A16 16 0 1 1 16 9", ramp(ctx, -16, -8, 16, 24, ...GOLD), 5.6, 2.4);
    at(ctx, 0, -11, 1, Math.PI, () => {
      stroke(ctx, "M-8 -9 V0 A8 8 0 0 0 8 0 V-9", RED[1], 7, 2.4);
      for (const x of [-8, 8]) solid(ctx, rounded(x - 3.5, -13, 7, 5.4, 1), STEEL[0], 1.8);
    });
  },
  iron_winch: (ctx) => {
    for (const s of [-1, 1]) stroke(ctx, `M${s * 4} 4 L${s * 17} 25`, STEEL[2], 5);
    winch(ctx, -1, 0, 20, STEEL, STEEL);
  },
  gem_pouch: (ctx) => {
    drawDiamond(ctx, -8, -13, 10, "#9ff3ff");
    drawGem(ctx, 9, -13, 9, "#e53963", 6);
    drawGem(ctx, 1, -18, 8, "#4fd08a", 8);
    shape(ctx, "M-12 -8 Q0 -4 12 -8 Q25 8 20 18 Q15 26 0 26 Q-15 26 -20 18 Q-25 8 -12 -8 Z", ramp(ctx, -18, -8, 18, 26, "#b48ae0", "#7a4bb0", "#472473"), 2.6);
    stroke(ctx, "M-12 -6 Q0 -1 12 -6", GOLD[1], 3.2, 2);
    glint(ctx, -12, 7, 2, 6, 0.4, 0.4);
  },
  old_camera: (ctx) => {
    solid(ctx, rounded(-10, -21, 17, 10, 2), "#3a2a20", 2.2);
    solid(ctx, rounded(-25, -14, 50, 35, 5), ramp(ctx, 0, -14, 0, 21, "#8a5a34", "#5e3a1e", "#3d2412"), 2.6);
    solid(ctx, rounded(-25, -14, 50, 7, 3), ramp(ctx, 0, -14, 0, -7, ...STEEL.slice(0, 3)), 1.8);
    solid(ctx, oval(0, 7, 13.5, 13.5), slant(ctx, 0, 7, 14, STEEL), 2.4);
    solid(ctx, oval(0, 7, 8.6, 8.6), slant(ctx, 0, 7, 9, ["#9fdcff", "#2f62a8", "#0f1c3a"]), 1.8);
    glint(ctx, -3, 3.6, 2.8, 1.8, -0.7, 0.9);
    sparkle(ctx, 18, -17, 12);
  },
  four_leaf_clover: (ctx) => {
    stroke(ctx, "M1 2 Q3 17 13 26", GREEN[2], 3.4, 2);
    for (let i = 0; i < 4; i++) {
      at(ctx, 0, -3, 1.08, (i * Math.PI) / 2 + Math.PI / 4, () => {
        shape(ctx, "M0 0 C-17 -5 -12 -22 -4 -19 Q0 -18 0 -14 Q0 -18 4 -19 C12 -22 17 -5 0 0 Z", ramp(ctx, 0, -20, 0, 0, "#b8ec7a", "#5fb03a", "#2f7a24"), 2.2);
        ctx.strokeStyle = "rgba(230,255,190,0.7)";
        ctx.lineWidth = 1.3;
        ctx.stroke(new Path2D("M0 -3 V-12"));
      });
    }
  },
  beast_whistle: (ctx) => at(ctx, -2, 2, 1.1, -0.2, () => {
    stroke(ctx, "M-12 -4 Q-24 -20 -8 -22", "#a8323c", 2.6);
    shape(ctx, "M-4 -8 H22 V3 H10 Q11 19 -4 19 Q-18 19 -18 5 Q-18 -8 -4 -8 Z", ramp(ctx, 0, -8, 0, 19, ...GOLD), 2.6);
    solid(ctx, oval(-4, 6, 6, 6), "#6b3e06", 1.8);
    solid(ctx, oval(-3, 8, 3, 3), "#c98f52", 1.2);
    solid(ctx, rounded(5, -10.4, 7, 5, 1), LINE, 1);
    stroke(ctx, "M18 -14 L21 -20 M25 -11 L30 -15", "#fff3d6", 2.2, 1.5);
  }),
  blast_goggles: (ctx) => {
    stroke(ctx, "M-28 -2 Q-22 -12 -14 -10 M28 -2 Q22 -12 14 -10", "#6d431c", 6, 2.2);
    stroke(ctx, "M-5 0 Q0 -4 5 0", STEEL[2], 5);
    for (const s of [-1, 1]) {
      solid(ctx, oval(s * 13, 1, 13, 13), slant(ctx, s * 13, 1, 13, COPPER), 2.6);
      solid(ctx, oval(s * 13, 1, 8.8, 8.8), slant(ctx, s * 13, 1, 9, ["#ffe9a0", "#ff8a26", "#a82a10"]), 1.8);
      glint(ctx, s * 13 - 3, -2.6, 3, 1.8, -0.7, 0.85);
    }
  },
  golden_gloves: (ctx) => {
    glove(ctx, 2, 1, 1.2, 0.12, GOLD, ["#c9332b", "#7d1016"]);
    sparkle(ctx, 18, -18, 10);
  },
  ruby_amulet: (ctx) => {
    ctx.setLineDash([0.1, 4.8]);
    stroke(ctx, "M-6 -5 Q-19 -14 -25 -29 M6 -5 Q19 -14 25 -29", GOLD[1], 3.2, 1.5);
    ctx.setLineDash([]);
    solid(ctx, oval(0, 9, 17, 17), slant(ctx, 0, 9, 17, GOLD), 2.6);
    drawGem(ctx, 0, 9, 12, "#e5304f", 6);
  },
  storm_bottle: (ctx) => {
    glow(ctx, 0, 6, 30, "rgba(80,170,255,0.55)", 0.2);
    shape(ctx, "M-6 -20 H6 V-11 Q22 -5 22 9 Q22 26 0 26 Q-22 26 -22 9 Q-22 -5 -6 -11 Z", "rgba(196,228,250,0.95)", 2.6);
    lightning(ctx, 0, 15, 0.42);
    at(ctx, 0, 2, 0.36, 0, () => COMPANION_ART.cloudStormy(ctx));
    solid(ctx, rounded(-7.5, -28, 15, 9, 2.4), ramp(ctx, -7, 0, 7, 0, ...WOOD), 2.2);
    glint(ctx, -15, 8, 2, 7, 0.1, 0.9);
  },
  dynamite_belt: (ctx) => {
    stroke(ctx, "M-26 -3 Q0 11 26 -3", "#6d431c", 10, 2.4);
    for (const [x, y, turn] of [[-18, 1, 0.12], [-6, 5, 0.04], [6, 5, -0.04], [18, 1, -0.12]]) dynamite(ctx, x, y - 2, 0.9, turn);
    stroke(ctx, "M-26 -1 Q0 13 26 -1", "#a56f38", 3.4, 1.8);
    fuse(ctx, 18, -14, 24, -22);
    fuse(ctx, -6, -11, -1, -20);
  },
  smelling_salts: (ctx) => {
    for (const [x, y] of [[-7, 0], [3, -3], [11, 1]]) stroke(ctx, `M${x} ${y - 14} q-4 -4 0 -8 t0 -7`, "#c9fff0", 2, 1.3);
    shape(ctx, "M-6 -11 H8 V-4 Q18 0 18 9 V20 Q18 26 12 26 H-10 Q-16 26 -16 20 V9 Q-16 0 -6 -4 Z", ramp(ctx, -16, 0, 18, 0, "#c9f6ff", "#54b6e0", "#1f6b9e"), 2.6);
    solid(ctx, rounded(-13, 6, 28, 13, 2), "#fff8e2", 1.6);
    stroke(ctx, "M1 8.5 V16.5 M-3 12.5 H5", "#e23b30", 3, 0);
    glint(ctx, -11, 2, 1.6, 3, 0.6, 0.85);
  },
  golden_goose: (ctx) => {
    at(ctx, -3, 20, 0.92, 0, () => {
      for (const x of [-7, 4]) at(ctx, x, 0, 1, 0, () => COMPANION_ART.gooseLeg(ctx));
      COMPANION_ART.gooseBody(ctx);
      at(ctx, 5, -14, 1, 0, () => COMPANION_ART.gooseWing(ctx));
    });
    at(ctx, 19, 27, 0.8, 0.12, () => COMPANION_ART.goldenEgg(ctx));
  },
  midas_crown: (ctx) => {
    shape(ctx, "M-23 15 L-26 -14 L-12 -1 L0 -23 L12 -1 L26 -14 L23 15 Z", ramp(ctx, -20, -20, 20, 16, ...GOLD), 2.6);
    solid(ctx, rounded(-24, 13, 48, 9, 3), ramp(ctx, -24, 0, 24, 0, ...GOLD.slice(1)), 2.4);
    for (const [x, y, colors] of [[-26, -15, BLUE], [0, -24, RED], [26, -15, BLUE]] as const) solid(ctx, oval(x, y, 3.8, 3.8), slant(ctx, x, y, 4, colors), 2);
    // The stones as King Rex wears them: one has been missing for 66 million years
    drawGem(ctx, 0, 5, 6.4, "#e5307f", 4);
    drawGem(ctx, -13.5, 7, 4.4, "#4fb4e8", 4);
    solid(ctx, new Path2D("M13.5 3 L17.5 7 L13.5 11 L9.5 7 Z"), "#4a2c0c", 1.6);
    glint(ctx, -17, 0, 1.6, 5, 0.1, 0.8);
  },
  titan_winch: (ctx) => {
    gear(ctx, -2, 2, 24, GOLD, 10);
    winch(ctx, -2, 2, 15.5, GOLD, STEEL);
    lightning(ctx, 19, 15, 0.5, 0.15);
  },
  hourglass: (ctx) => {
    glow(ctx, 0, 0, 30, "rgba(255,224,130,0.7)", 0.2);
    hourglass(ctx, 0, 0, 1.06, GOLD, "#ffb12c");
    for (const s of [-1, 1]) stroke(ctx, `M${s * 14.5} -19 V19`, GOLD[1], 2.6, 1.6);
  },
  loaded_dice: (ctx) => {
    const die = (x: number, y: number, turn: number, colors: readonly string[], pip: string, pips: readonly [number, number][]) => at(ctx, x, y, 1, turn, () => {
      solid(ctx, rounded(-13, -13, 26, 26, 5), slant(ctx, 0, 0, 15, colors), 2.6);
      ctx.fillStyle = pip;
      for (const [px, py] of pips) ctx.fill(oval(px * 6.6, py * 6.6, 2.7, 2.7));
    });
    die(-10, 8, -0.28, RED, "#fffdf2", [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]);
    die(12, -8, 0.32, GOLD, "#6b3e06", [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]);
    sparkle(ctx, -18, -17, 9);
  },
};

/** The hats the miner wears. */
const TRANSFORMATIONS: Record<string, Draw> = {
  magnetron: hat("magnetronGear", 0.88, 36, 0),
  demolitionist: hat("demolitionistGear", 1.08, 43, -2),
  tycoon: hat("tycoonGear", 0.98, 36, -2),
  chronomancer: hat("chronomancerGear", 0.92, 43, 0),
  wanderer: hat("wandererGear", 1.02, 40, 0),
  beastmaster: hat("beastmasterGear", 1.12, 28, -1),
  superconductor: hat("superconductorGear", 1.02, 41, -1),
};

/** Pictures that don't belong to an item. */
const OTHERS: Record<string, Draw> = {
  /** Something you don't get to see yet (Squint's Market). */
  mystery: (ctx) => {
    letters(ctx, "?", 0, 3, 58, ramp(ctx, 0, -22, 0, 26, GOLD[0], GOLD[1], GOLD[2]), LINE, 8);
    sparkle(ctx, 17, -17, 8);
    sparkle(ctx, -18, 13, 5);
  },
  trophy: (ctx) => {
    for (const s of [-1, 1]) stroke(ctx, `M${s * 13} -15 Q${s * 27} -17 ${s * 23} -4 Q${s * 20} 4 ${s * 9} 6`, GOLD[1], 4.6, 2.2);
    shape(ctx, "M-13 25 L-11 17 H11 L13 25 Z", ramp(ctx, 0, 16, 0, 26, "#8a5a2c", "#54300f"), 2.4);
    shape(ctx, "M-3.5 7 H3.5 L5 18 H-5 Z", ramp(ctx, -5, 0, 5, 0, GOLD[0], GOLD[1], GOLD[2]), 2.2);
    shape(ctx, "M-16 -23 H16 Q17 2 0 10 Q-17 2 -16 -23 Z", ramp(ctx, -16, 0, 16, 0, GOLD[0], GOLD[1], GOLD[2]), 2.6);
    star(ctx, 0, -9, 7.5);
    glint(ctx, -10, -13, 2, 7, 0.1, 0.75);
    sparkle(ctx, 14, -21, 9);
  },
};

const ICONS: Record<string, Draw> = { ...ENHANCEMENTS, ...TRINKETS, ...TRANSFORMATIONS, ...OTHERS };

/** The icons' own drawing size, world units. */
const BOX = 64;
const SIZES = { large: 1.7 * ART_SCALE, small: 0.7 * ART_SCALE } as const;
export type IconSize = keyof typeof SIZES;

export const hasIcon = (id: string): boolean => id in ICONS;

/** The texture of an icon (painted the first time). "small" is for the HUD: a big picture shrunk that far would flicker. */
export function iconTexture(scene: Phaser.Scene, id: string, size: IconSize = "large"): string {
  const key = `icon:${id}:${size}`;
  const px = Math.round(BOX * SIZES[size]);
  paint(scene, key, px, px, (ctx) => {
    ctx.translate(px / 2, px / 2);
    ctx.scale(SIZES[size], SIZES[size]);
    const draw = ICONS[id];
    if (draw) draw(ctx);
    else drawChest(ctx, 0, 0, 20); // something new that has no picture yet
  });
  return key;
}

/** Paint them all ahead of time, a few per step. */
export function* paintIcons(scene: Phaser.Scene): Generator<void> {
  let n = 0;
  for (const id of Object.keys(ICONS)) {
    iconTexture(scene, id);
    iconTexture(scene, id, "small");
    if (++n % 4 === 0) yield;
  }
}
