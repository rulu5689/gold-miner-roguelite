import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { decorLights, groundTexture } from "../art/decor";
import { paintHooks } from "../art/hookArt";
import { Effects } from "../art/effects";
import { addScenery } from "../art/scenery";
import { ART_SCALE, effectTextures, mineralTexture } from "../art/textures";
import { Ambience } from "../components/ambience";
import { BuriedIdol } from "../components/buriedIdol";
import { LuckyDraw } from "../components/luckyDraw";
import { DEEP_BLUE, deepLight } from "../components/deepLight";
import { Auras } from "../components/auras";
import { Companions } from "../components/companions";
import { beyond, Glides } from "../components/glide";
import { HookView, type Lash } from "../components/hookView";
import { GoldenSoil } from "../components/goldenSoil";
import { MagnetView } from "../components/magnetView";
import { HotWinch } from "../components/hotWinch";
import { Miner } from "../components/miner";
import { LIVE_DEPTH, Photo } from "../components/photo";
import { COLLAPSE_MS, Roof } from "../components/roof";
import { ShotClock } from "../components/shotClock";
import { Spectacle } from "../components/spectacle";
import { Storm, type BoltLook, type StormScene } from "../components/storm";
import { Tremor } from "../components/tremor";
import { GAME_HEIGHT, GAME_WIDTH, IS_DEV, UI_SCALE, UI_WIDTH } from "../config";
import { Hook, MAGNET_ALL_MAX_WEIGHT, ORBIT_SPIN, type HookState } from "../entities/Hook";
import { sound } from "../audio/sound";
import type { AchievementTracker } from "../game/achievements";
import type { SaveCodes } from "../game/saveCode";
import { continueWith, storeSavedRun, type LevelStart, type SavedRun } from "../game/savedRun";
import { matchesFor, matchNote } from "../game/against";
import { ACTIVE_KEY, canUseActive } from "../game/actives";
import { combosOf } from "../game/combos";
import { levelsAfterWin } from "../game/ending";
import { canFinish, FINISH_KEY } from "../game/finish";
import { GROWTHS_PER_LEVEL, nextToGrow } from "../game/goldenSoil";
import { meetingSpot } from "../game/lead";
import { bestAround, boltPath, isGem, leapFrom, MAX_PULLS, nearestFirst, underCloud, type BoltPath } from "../game/lightning";
import { ARMS, firstRockInLine, golemArms, type Arm } from "../game/pickaxe";
import { inBag } from "../game/trinkets";
import { persist, RequestLine } from "../game/requestLine";
import { harpoonShot, levelHook, type HookParams } from "../game/hookParams";
import { DEEP_Y, GROUND_Y, HOOK_ORIGIN } from "../game/layout";
import { saveProfile } from "../game/profile";
import { Momentum } from "../game/momentum";
import { ExtraThrows } from "../game/oneMoreRock";
import type { VisitLog } from "../game/visitLog";
import { motionAt } from "../game/motion";
import type { BossState, BurglarState, CollectResult, CompanionResult, FieldItem, GrabResult, LevelPlan, LevelResult, Mineral, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { bonusReason, kindOfThing } from "../i18n/content";
import { t } from "../i18n";
import { ActiveButton, FinishButton, Hud, pauseButton } from "../ui/hud";
import { PotSigns } from "../ui/potSigns";
import { TOUCH } from "../ui/touch";
import { gradeColor, kindColor } from "../ui/icon";
import { MenuButton } from "../ui/menu";
import { aim, FrameWatch, setGraphics, sharpness } from "../ui/screen";
import { serverNotice } from "../ui/serverNotice";
import { panel, textStyle, titleStyle } from "../ui/style";
import { BigGus } from "../components/bigGus";
import type { BossBody } from "../components/bossBody";
import { Conveyor } from "../components/conveyor";
import { Goblin } from "../components/goblin";
import { Golem } from "../components/golem";
import { KingRex, type RexAttack, type RexStep } from "../components/kingRex";
import { RockSnake } from "../components/rockSnake";
import { boneGoal, bossRadius, bossWords, formWords, guardsHeart, innerLayer, isFood, isPlate, isSolid, neighbour, stripGoal, stripProgress } from "../game/boss";
import { Belt, inRow, wouldBurst } from "../game/belt";
import { Blasts } from "../game/blasts";
import { BELLY, closeUpTail, countOn, hasRoomFor, isLooseBone, isOn, isTucked } from "../game/fossil";
import { fallingApart, mayBreak } from "../game/fossilForms";
import { Ring } from "../game/ring";
import { clockRate } from "../game/clock";
import { gainLine, GEM_COLOR, gemBadges, grownGems, type GrownGem } from "../game/gems";
import { nearestOn, pulledAside } from "../game/rope";
import { closeUp, LUMP_SPEED } from "../game/snake";
import { nextScene, takeNewUpgrades } from "./flow";
import type { PauseData } from "./PauseScene";

/** A field item plus the flags the hook needs. */
type HookItem = FieldItem & {
  small: boolean;
  magnetic: boolean;
  homingTarget: boolean;
  vacuumable: boolean;
  drillable: boolean;
  brittle: boolean;
  bursts: boolean;
  solid: boolean;
  phased: boolean;
  metal: boolean;
};

/** Longest frame we simulate in one go (avoids huge jumps after a tab switch). */
const MAX_FRAME_SECONDS = 0.1;
/** The first frames of a level take as long as building it did: they don't count. */
const SETTLING_FRAMES = 2;
/** A haul's items pay out this far apart, ms. */
const PAYOUT_GAP_MS = 110;
/** Out of step with the backend again this soon after catching up: something is really wrong. */
const CATCH_UP_EVERY_MS = 10_000;
const ITEM_DEPTH = 5;

/** A rock melting: white-hot (0), orange, dark red (1). */
function moltenColor(k: number): number {
  const [from, to, at] = k < 0.5 ? [0xffe9b0, 0xff8a1e, k * 2] : [0xff8a1e, 0xb32a0c, k * 2 - 1];
  const mix = (shift: number) => Math.round(((from >> shift) & 255) * (1 - at) + ((to >> shift) & 255) * at) << shift;
  return mix(16) | mix(8) | mix(0);
}
/** Pack Mule: what weighs more than this altogether is a heavy load. */
const HEAVY_LOAD = 5;
/** Harpoon Gun: how fast it turns to where you point (per second), and with the arrow keys (rad/s); closer to the winch than this, px, pointing says nothing. */
const HARPOON_TURN = 24;
const HARPOON_KEYS = 0.8;
const HARPOON_MIN = 26;
/** Handbrake: how fast the swing slows down and picks up again, per second. */
const BRAKING = 9;
/** Mixed Bag pays for this many different kinds in a row (as in the backend). */
const MIXED_KINDS = 3;
/** Gambler's Coin: it's in the air for this long, ms. */
const FLIP_MS = 420;
const CREATURE_DEPTH = 6;
const TREASURE = new Set(["gold", "gem", "chest", "creature", "crystal", "pot"]);
/** Color of the stars when a treasure is caught, by category. */
const TREASURE_GLOW: Record<string, number> = { gem: 0xa8f0ff, crystal: 0xd3b8ff, creature: 0xffd9e6 };
const HOOK_DEPTH = 11;
/** Lucky Dip: the dark, and the light in it, over everything in the ground. */
const DRAW_DEPTH = 8;
/** Items grabbed from a distance fly onto the hook over this many seconds (instead of teleporting). */
const PULL_SECONDS = 0.16;
/** What lightning pulls in from far away flies this fast, px per second. */
const PULL_SPEED = 1900;
/** Kraken lash: the tentacle reaches out for this long before it yanks the loot back. */
const LASH_EXTEND = 0.07;
/** A transformation completed between levels is shown this long after the level starts (its name comes first), ms. */
const FIRST_BANNER_MS = 2300;
/** The Treasure Map's treasure. */
const IDOL = "golden_idol";
/** Hauls worth at least this make the miner cheer. */
const CHEER_VALUE = 300;
/** ...and wave the hat (so do trinkets and critical hits). */
const HAT_VALUE = 800;
/** Hot Streak: reel speed multiplier for the hot throw. */
const HOT_REEL = 3;
/** Gold Rain Totem: seconds between showers (the backend caps showers per level). */
const GOLD_RAIN_EVERY = 20;
/** What a Special Delivery drops. */
const KEG = "tnt_keg";
const GOLD_RAINS_PER_LEVEL = 3;
/** The Nugget Burglar's first heist starts this long after the level does. */
const FIRST_HEIST_SECONDS = 1;
/** While he's in a burrow he's kept here, where nothing can touch him. */
const UNDERGROUND = -5000;
/** King Rex sniffs around this long before he pulls a loose bone back on. */
const SNIFF_SECONDS = 0.8;
/** On his level, what lies on the ground is drawn in front of him. */
const IN_FRONT = 0.4;
/** The Rock Snake hisses this long before it dashes. */
const DASH_WARNING_MS = 450;
/** Pieces on Big Gus's belt shake for this long before they burst, and a burst this soon after another belongs to the same chain. */
const BURST_WARNING_MS = 200;
const CHAIN_SECONDS = 1.6;
/** Loose Change: what the backend calls the coins you toss the Nugget Burglar. */
const BAIT = "loose_coins";
/** Lead Line: how far ahead it looks for him, and in what steps (seconds). */
const LEAD_SECONDS = 3;
const LEAD_STEP = 1 / 30;
/** Rubber Band: King Rex has the rope for this long before it snaps back at him (seconds). */
const BAND_STRETCH = 0.45;
/** ...and how much further King Rex stretches his neck to get at a rope that looks this tasty. */
const BAND_REACH = 1.5;
/** Things that fly to their place on the field take this long, ms. */
const FLIGHT_MS = 550;
/** Sandstone: the color over a boss's stones. */
const SANDY = 0xf2cf96;
/** Superconductor: a bolt waits this long before it jumps on, seconds. */
const LEAP_SECONDS = 0.13;
/** Tithe Shrine: what the shrine needs at the end of a level to give a trinket. */
const SHRINE_PRICE = 500;
/** Creatures never get slower than this share off, however many whistles there are. */
const SLOWEST_CREATURES = 0.7;
/** Photo finish: a moment to read what came in, before the level ends (seconds). */
const PHOTO_REST = 0.7;
/** Boss beaten, and its heart is home and paid: seconds to enjoy it before the level ends. */
const VICTORY_REST = 2.4;
/** Rush Hour: the last seconds of a level. Lucky Seven: every this many items (both as in the backend). */
const RUSH_SECONDS = 10;
const BUZZER_SECONDS = 10;
/** Buzzer Beater's clock stands here. */
const SHOT_CLOCK = { x: HOOK_ORIGIN.x + 104, y: GROUND_Y };
const LUCKY_EVERY = 7;
/** Categories the lightning can pull (crystals would just shatter). */
const LIFTABLE_TREASURE = new Set(["gold", "gem", "chest", "creature", "pot"]);
/** What the Mole Sapper digs out (it lies still), and how close to the winch he leaves it alone, px. */
const SAPPED = new Set(["gold", "gem", "chest", "pot", "crystal"]);
const SAPPER_LEAVES = 270;

/**
 * Plays one level. The frontend handles the hook, collisions and drawing;
 * every rule decision (money, explosions, level result) comes from the backend.
 */
export class GameScene extends Phaser.Scene {
  private run!: RunState;
  private api!: GameApi;
  private minerals!: Map<string, Mineral>;
  private hook!: Hook<HookItem>;
  private field: HookItem[] = [];
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  /** Where each creature's path is centred (the backend's x, y). */
  private homes = new Map<number, { x: number; y: number }>();
  /** Seconds since the level started (drives creature paths). */
  private clock = 0;
  /** Sound: px reeled since the last winch click, and the last whole second ticked. */
  private reeled = 0;
  private lastTick = 0;
  /** Sprites flying onto the hook: where they started, seconds so far, and whether a lash grabbed them. */
  private pulls = new Map<number, { x: number; y: number; t: number; lash: boolean; over?: number }>();
  /** Claw grip: 0 open, 1 shut (eased toward a target every frame). */
  private clawGrip = 0.55;
  private hookView!: HookView;
  private magnetView!: MagnetView;
  private auras!: Auras;
  private companions!: Companions<HookItem>;
  private tremor!: Tremor;
  /** Things on their way to a new place in the ground. */
  private glides!: Glides<HookItem>;
  /** Treasure the sapper couldn't move: no room. */
  private wedged = new Set<number>();
  private show!: Spectacle;
  private ambience!: Ambience;
  /** The most a throw has carried so far (each one more gets a count). */
  private comboSeen = 0;
  /** Bounty Board: the poster over the wanted treasure. */
  private poster: Phaser.GameObjects.Container | null = null;
  /** Treasure Map: the idol, as long as it's this level's and nobody has it. */
  private buried: BuriedIdol | null = null;
  /** Old Camera: time is up and the ground is a photograph, but the hook and the companions still finish their work. */
  private photo: Photo | null = null;
  /** Seconds since everything in the photo finish was done. */
  private photoRest = 0;
  /** Smelling Salts were used on this level. */
  private salted = false;
  /** Lead Line dots. */
  private aimDots!: Phaser.GameObjects.Graphics;
  /** Gold shaking in the ground near a Magnetron hook. */
  private rattling = new Set<number>();
  private miner!: Miner;
  private hud!: Hud;
  private effects!: Effects;
  private upgradeDefs = new Map<string, Upgrade>();
  private trinketDefs = new Map<string, Trinket>();
  private transformationDefs = new Map<string, Transformation>();
  /** The active enhancement: a run holds one at a time. */
  private active: Upgrade | null = null;
  private activeButton: ActiveButton | null = null;
  private reelBoostLeft = 0;
  /** Handbrake, Harpoon Gun: it has been used and waits for the next throw. */
  private primed = false;
  /** Harpoon Gun: this throw is its shot. */
  private harpooning = false;
  /** ... where it should point, and the finger that aims it (it shoots when the finger lets go). */
  private harpoonAim = 0;
  private aimingFinger: number | null = null;
  private harpoonHint: Phaser.GameObjects.Text | null = null;
  private arrows?: Record<"LEFT" | "RIGHT", Phaser.Input.Keyboard.Key>;
  /** Pack Mule: heavy loads pulled up on this level. */
  private muleLoads = 0;
  /** Where the hook turned around on this throw. */
  private turned = { x: 0, y: 0 };
  /** Turbo Reel multiplier while it lasts. */
  private turboMult = 1;
  /** Hot Streak: the next throw is hot / this throw is hot. */
  private hotNext = false;
  private hotThrow = false;
  private momentum = new Momentum(0, 0);
  /** This throw blew something up or broke it: it may come back without a catch (Momentum). */
  private struck = false;
  private hotWinch: HotWinch | null = null;
  /** Static Charge fired: strike as soon as the hook is out. */
  private pendingLightning = false;
  /** This throw: how much lightning has pulled in, and what it does only once (Gem Spark, Superconductor's leap, the Dynamo). */
  private pulled = 0;
  private gemJumped = false;
  private conducted = false;
  private dynamoSpent = false;
  /** Storm in a Bottle: still corked. */
  private bottled = false;
  /** What lightning has pulled in crackles; a Thunderbolt's catch is in the air on its way up. */
  private readonly caught = new Set<number>();
  private readonly airborne = new Set<HookItem>();
  /** Lucky Dip: the game waits while the light jumps from one thing in the ground to the next. */
  private dip: LuckyDraw | null = null;
  private drawing = false;
  /** Nuggets the mole or the magpie is carrying home, with what the backend says they pay. */
  private readonly molePay = new Map<number, { sprite: Phaser.GameObjects.Image | undefined; paid: Promise<CompanionResult> }>();
  private rainClock = 0;
  private rains = 0;
  /** Golden Soil: seconds the next nugget has been growing for, and how many have grown on this level. */
  private soilClock = 0;
  private growths = 0;
  private soil: GoldenSoil | null = null;
  private shotClock: ShotClock | null = null;
  /** Tycoon: money at level start, and how many $1,000 steps have paid out. */
  private levelStartMoney = 0;
  private tycoonPaid = 0;
  /** Items the backend removed (blasts, knockouts): never collect them. */
  private gone = new Set<number>();
  private storm!: Storm;
  /** Achievements: counts what happens in play (see game/achievements.ts). */
  private tracker!: AchievementTracker;
  private throwBounces = 0;
  private lastHookState: HookState = "swinging";
  /** Set once the level's target is reached (for "time left" achievements). */
  private targetReached = false;
  private timeLeft = 0;
  /** ▶❚❚ was pressed: it ends as soon as the hook is home. */
  private finishing = false;
  /** Phoenix: gold it melted out of rocks on this throw, and the light on each. */
  private readonly hot = new Map<number, Phaser.GameObjects.Image>();
  /** Rocks that a blast has probably destroyed: nothing can catch them any more. */
  private readonly blasts = new Blasts<HookItem>();
  private finishButton!: FinishButton;
  private ended = false;
  /** One more rock: time is up, the target is reached, and you go on at your own risk (null: not there yet). */
  private extra: ExtraThrows | null = null;
  private roof: Roof | null = null;
  private signs: PotSigns | null = null;
  private question: Phaser.GameObjects.Container | null = null;
  /** When something last arrived at the winch (scene time). */
  private landedAt = -Infinity;
  /** The money the backend last told of: some of it may still be flying to the counter. */
  private banked = 0;
  /** Where the clocks were, when this level is being continued. */
  private saved: SavedRun | null = null;
  /** Boss level: its body (a golem, a snake, a goblin or a skeleton), seconds toward its next attack, plates left, and whether it's beaten. */
  private bossBody: BossBody | null = null;
  private golem: Golem | null = null;
  private ring: Ring<HookItem> | null = null;
  private snake: RockSnake | null = null;
  private goblin: Goblin | null = null;
  private rex: KingRex | null = null;
  /** Big Gus: whether the Handbrake is holding his belt, him, his belt, and the pieces that are in his mouth right now. */
  private braked = false;
  private gus: { him: BigGus; belt: Belt<HookItem>; conveyor: Conveyor } | null = null;
  private meals = 0;
  /** Bursts on his belt one right after another, and when the last one was. */
  private chain = { count: 0, at: -Infinity };
  /** King Rex: seconds until he pulls a loose bone back on, bones on their way back, seconds he still holds the rope, and seconds until a bone tears off. */
  private sniff = 0;
  private mending = 0;
  private ropeHeld = 0;
  private tearing = 0;
  /** How far he has pulled the rope over to his mouth, 0 to 1. */
  private bitten = 0;
  /** A piece came along with the one the hook grabbed (once per throw). */
  private cameAlong = false;
  /** King Rex bit this throw's rope, and it snapped back at him. */
  private snappedBack = false;
  /** Loose Change: he's counting your coins. */
  private counting = false;
  /** Stones just growing at the snake's tail (their sprites are still popping up). */
  private growing = new Set<number>();
  private bossClock = 0;
  private platesSeen = -1;
  private guardsLeft = 0;
  private heartOpen = false;
  /** The hook has had the boss's heart: the fight is won, and the clock stands still while the heart comes home. */
  private bossWon = false;
  private victoryRest = 0;
  private heartPulse: Phaser.Tweens.Tween | null = null;
  /** Backend calls run one after another, so "finish level" always comes after the last haul. */
  private line!: RequestLine;
  /** The game holds still while an answer from the backend is overdue. */
  private holding = false;
  private waitingNotice: Phaser.GameObjects.Container | null = null;
  private settling = 0;
  private readonly frames = new FrameWatch();

  constructor() {
    super("GameScene");
  }

  init(start: LevelStart): void {
    const { saved, ...run } = start;
    this.run = structuredClone(run);
    this.saved = saved ?? null;
    this.field = [];
    this.sprites.clear();
    this.homes.clear();
    this.pulls.clear();
    this.hot.clear();
    this.blasts.clear();
    this.clawGrip = 0.55;
    this.rattling.clear();
    this.clock = 0;
    // A continued level goes on with the time that was left (none: it ends right away, as it was about to).
    this.timeLeft = saved ? Math.max(0.05, saved.time_left) : run.time_limit;
    this.ended = false;
    this.extra = this.roof = this.signs = this.question = null;
    this.banked = run.money;
    this.landedAt = -Infinity;
    this.reelBoostLeft = 0;
    this.primed = saved?.primed ?? false;
    this.harpooning = false;
    this.harpoonAim = 0;
    this.harpoonHint = null;
    this.aimingFinger = null;
    this.muleLoads = saved?.mule_loads ?? 0;
    this.turboMult = 1;
    this.hotNext = false;
    this.hotThrow = false;
    this.momentum = new Momentum(run.effects.momentum, run.effects.momentum_max, saved?.streak ?? 0);
    this.struck = false;
    this.hotWinch = null;
    this.pendingLightning = this.gemJumped = this.conducted = this.dynamoSpent = false;
    this.wedged.clear();
    this.pulled = 0;
    this.bottled = this.run.effects.opening_bolts > 0 && !this.run.first_haul_done;
    this.caught.clear();
    this.airborne.clear();
    this.dip = null;
    this.drawing = false;
    this.rainClock = saved?.rain_clock ?? 0;
    this.rains = run.rains;
    this.soilClock = saved?.soil_clock ?? 0;
    this.growths = run.growths;
    this.soil = null;
    this.shotClock = null;
    this.levelStartMoney = saved?.start_money ?? run.money;
    this.tycoonPaid = Math.max(0, Math.floor((run.money - this.levelStartMoney) / 1000));
    this.gone = new Set();
    this.throwBounces = 0;
    this.cameAlong = false;
    this.snappedBack = false;
    this.comboSeen = 0;
    this.lastHookState = "swinging";
    this.targetReached = false;
    this.activeButton = null;
    this.line = new RequestLine({
      onWaiting: (waiting) => this.hold(waiting),
      onStopped: (why) => (why === "out-of-step" ? void this.catchUp() : this.showError()),
    });
    this.holding = false;
    this.waitingNotice = null;
    this.settling = SETTLING_FRAMES;
    this.poster = null;
    this.buried = null;
    this.molePay.clear();
    this.photo = null;
    this.photoRest = 0;
    this.finishing = false;
    this.salted = saved?.salted ?? false;
    this.bossBody = this.golem = this.snake = this.goblin = this.rex = null;
    this.gus = null;
    this.braked = false;
    this.meals = 0;
    this.chain = { count: 0, at: -Infinity };
    this.ring = null;
    this.sniff = this.mending = this.ropeHeld = this.tearing = this.bitten = 0;
    this.growing.clear();
    this.counting = false;
    this.bossClock = saved?.boss_clock ?? 0;
    this.platesSeen = -1;
    this.heartOpen = false;
    this.bossWon = false;
    this.victoryRest = 0;
    this.heartPulse = null;
  }

  create(): void {
    aim(this, 1, GAME_WIDTH, GAME_HEIGHT);
    this.api = this.registry.get("api") as GameApi;
    this.minerals = new Map((this.registry.get("minerals") as Mineral[]).map((m) => [m.id, m]));
    this.upgradeDefs = new Map(((this.registry.get("upgrades") as Upgrade[] | undefined) ?? []).map((u) => [u.id, u]));
    this.trinketDefs = new Map(((this.registry.get("trinkets") as Trinket[] | undefined) ?? []).map((t) => [t.id, t]));
    this.transformationDefs = new Map(((this.registry.get("transformations") as Transformation[] | undefined) ?? []).map((t) => [t.id, t]));
    this.active = Object.keys(this.run.active_charges).flatMap((id) => this.upgradeDefs.get(id) ?? [])[0] ?? null;
    this.field = this.run.items.map((item) => this.toHookItem(item));

    effectTextures(this);
    addScenery(this, this.run.level, 1, groundTexture(this, this.run.seed, this.run.level));
    this.ambience = new Ambience(this, decorLights(this.run.seed, this.run.level));
    this.miner = new Miner(this, HOOK_ORIGIN.x, HOOK_ORIGIN.y, GROUND_Y);
    this.miner.wear(this.run.transformations);

    if (this.run.boss?.burglar) {
      const size = this.minerals.get(this.run.boss.heart)!.radius;
      this.bossBody = this.goblin = new Goblin(this, this.run.boss, size, ITEM_DEPTH, CREATURE_DEPTH + 0.5);
      if (!this.saved) this.bossClock = this.run.boss.action_every - FIRST_HEIST_SECONDS;
    } else if (this.run.boss?.fossil) {
      this.bossBody = this.rex = new KingRex(this, this.run.boss, ITEM_DEPTH);
      this.rex.onStep = (step) => this.rexSteps(step);
    } else if (this.run.boss?.snake) this.bossBody = this.snake = new RockSnake(this, this.run.boss, CREATURE_DEPTH - 0.5, { every: this.run.effects.confuse_every, seconds: this.run.effects.confuse_seconds });
    else if (this.run.boss?.belt) {
      const him = new BigGus(this, this.run.boss, ITEM_DEPTH);
      this.bossBody = him;
      this.gus = { him, belt: new Belt(this.run.boss.belt, this.run.effects.burst_reach), conveyor: new Conveyor(this, this.run.boss.belt, ITEM_DEPTH) };
    } else if (this.run.boss) {
      this.bossBody = this.golem = new Golem(this, this.run.boss.x, this.run.boss.y, ITEM_DEPTH - 2);
      this.ring = new Ring(this.run.boss, innerLayer(this.run.boss), HOOK_ORIGIN);
    }
    for (const item of this.field) this.sprites.set(item.id, this.makeSprite(item));
    ARMS.forEach((arm, i) => this.run.boss && this.run.boss.arms_out[i] > 0 && this.golem?.stick(arm)); // a level that's being continued
    this.golem?.setArms(this.run.boss!.arms_out);
    this.moveRex(0);

    this.hook = new Hook<HookItem>(HOOK_ORIGIN.x, HOOK_ORIGIN.y, this.hookNow, { width: GAME_WIDTH, height: GAME_HEIGHT });
    this.updateBoss(); // a boss's heart starts covered
    for (const step of paintHooks(this)) void step;
    this.hookView = new HookView(this, HOOK_DEPTH);
    this.aimDots = this.add.graphics().setDepth(HOOK_DEPTH);
    this.tracker = this.registry.get("tracker") as AchievementTracker;
    this.tracker.paused = this.run.practice; // practice doesn't count toward achievements
    this.effects = new Effects(this, this.tracker.profile.settings);
    this.magnetView = new MagnetView(this, HOOK_DEPTH - 0.5, ITEM_DEPTH - 0.5, this.tracker.profile.settings);
    this.auras = new Auras(this, HOOK_DEPTH - 0.4, CREATURE_DEPTH - 0.5, this.tracker.profile.settings);
    this.glides = new Glides<HookItem>(this, (item) => {
      if (!this.field.includes(item)) return false;
      this.sprites.get(item.id)?.setPosition(item.x, item.y);
      return true;
    });
    this.companions = new Companions(this, GROUND_Y, { surface: 9.5, underground: LIVE_DEPTH }, this.effects, {
      nugget: () => this.nearest((i) => i.mineral_id === "gold_small" && !i.petrified, (i) => Math.hypot(i.x - HOOK_ORIGIN.x, i.y - HOOK_ORIGIN.y)),
      rock: () => this.nearest((i) => this.isRock(i) && (!this.run.boss?.fossil || mayBreak(this.run.boss.fossil, this.field, i)), (i) => i.y),
      isThere: (item) => this.field.includes(item) && this.isFree(item),
      take: (item) => this.carriedOff(item, "mole"),
      treasure: () => this.buriedTreasure(),
      behind: (item) => beyond(HOOK_ORIGIN, item, item.radius + 15),
      heave: (item) => this.sapperHeaves(item),
      delivered: (item) => this.moleDelivers(item),
      stomp: (item) => this.golemStomps(item),
      bone: () => this.nearest((i) => this.isStray(i), (i) => Math.hypot(i.x - HOOK_ORIGIN.x, i.y - HOOK_ORIGIN.y)),
      snatch: (item) => this.pupSnatches(item),
      nuggetNear: (spot) => this.nearest((i) => i.mineral_id === "gold_small" && !i.petrified, (i) => Math.hypot(i.x - spot.x, i.y - spot.y)),
      pluck: (item) => this.carriedOff(item, "magpie"),
      dropped: (item) => this.moleDelivers(item),
      below: (x) => underCloud(x, this.pullable({ x, y: 0 })),
      hookIsOut: () => this.hook.state !== "swinging" && this.pulled < MAX_PULLS,
      rumble: () => sound.rumble(),
      strike: (item, from) => this.cloudStrikes(item, from),
    });
    this.tremor = new Tremor(this, { x: HOOK_ORIGIN.x, y: GROUND_Y }, GAME_WIDTH, HOOK_DEPTH + 0.8, this.effects);
    this.runBelt(0);
    if (this.run.effects.momentum > 0) this.hotWinch = new HotWinch(this, this.effects, HOOK_ORIGIN, 9.01);
    if (this.run.effects.golden_soil > 0 && !this.run.boss) this.soil = new GoldenSoil(this, this.effects, ITEM_DEPTH - 0.3);
    if (this.run.effects.buzzer > 0) this.shotClock = new ShotClock(this, this.effects, SHOT_CLOCK, 9.4);
    this.show = new Spectacle(this, this.effects, this.tracker.profile.settings);
    this.storm = new Storm(this, HOOK_DEPTH + 1, ITEM_DEPTH - 0.4, this.effects, this.tracker.profile.settings);

    this.hud = new Hud(this, (item) => {
      sound.click();
      this.pause({ view: "items", item });
    });
    this.showBuild();
    this.hud.setTransformations(this.transformationBadges());
    this.showGems();
    this.hud.setTheme(this.run.practice ? `${this.run.archetype_name} · Practice` : this.run.archetype_name);
    if (this.active) this.activeButton = new ActiveButton(this, this.hud.root, this.active.id, ACTIVE_KEY, () => this.useActive());
    this.finishButton = new FinishButton(this, this.hud.root, FINISH_KEY, () => this.finishEarly());
    this.markTheDeep();
    pauseButton(this, this.hud.root, () => {
      sound.click();
      this.pause();
    });
    this.introduceLevel();
    this.pinBounty();
    this.buryIdol();
    this.trackLevelStart();
    if (!this.run.practice) this.visitLog?.enter(this.run.run_id, this.run.level, this.run.level === 1 && !this.saved);
    this.welcomeNewItems();
    if (this.harpoonReady) this.explainHarpoon(); // the page was closed with it loaded

    // Treasure twinkles now and then
    this.time.addEvent({ delay: 180, loop: true, callback: () => this.twinkle() });

    const fire = () => {
      if (this.photo || this.finishing || this.drawing || this.bossWon) return;
      if (this.timeLeft <= 0 && !this.extra?.ready(this.hook.state)) return;
      if (this.harpoonReady) this.hook.point(this.harpoonAim); // right there, even if it's still turning
      this.hook.fire();
    };
    this.input.keyboard?.on("keydown-ESC", () => this.pause());
    this.input.keyboard?.on("keydown-SPACE", fire);
    this.input.keyboard?.on("keydown-DOWN", fire);
    this.arrows = this.input.keyboard?.addKeys("LEFT,RIGHT") as typeof this.arrows;
    // Pressing a button must not also fire the hook.
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return;
      if (this.harpoonReady) {
        this.aimHarpoon(p);
        if (p.wasTouch) {
          this.aimingFinger = p.id; // a finger covers what it points at: it can still slide, and shoots when it lets go
          return;
        }
      }
      fire();
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (this.harpoonReady && (!p.wasTouch || p.id === this.aimingFinger)) this.aimHarpoon(p);
    });
    const letGo = (p: Phaser.Input.Pointer) => {
      if (p.id !== this.aimingFinger) return;
      this.aimingFinger = null;
      if (!this.harpoonReady || p.wasCanceled) return;
      this.aimHarpoon(p);
      fire();
    };
    this.input.on("pointerup", letGo).on("pointerupoutside", letGo);
    // On a phone the thumbs rest beside the picture: that counts too (but it's no place to aim at)
    if (TOUCH) this.input.on("pointerdownoutside", () => !this.harpoonReady && fire());
    this.input.keyboard?.on(`keydown-${ACTIVE_KEY}`, () => this.useActive());
    this.input.keyboard?.on(`keydown-${FINISH_KEY}`, (event: KeyboardEvent) => !event.repeat && this.finishEarly());

    const line = this.line;
    this.events.once("shutdown", () => line.mute());
    this.cameras.main.fadeIn(300, 0, 0, 0);
    sound.startMusic(this.run.seed * 31 + this.run.level);
    this.reeled = 0;
    this.lastTick = Math.ceil(this.timeLeft);
    this.remember();
    if (this.run.boss?.defeated) this.finishVictory(this.run.boss);
    this.updateHud();
    this.drawHook();
  }

  update(_time: number, deltaMs: number): void {
    if (this.ended && this.extra?.over) {
      // Cashed out or caved in: the counter rolls on, and the miner takes it in
      this.updateHud();
      this.miner.update(Math.min(deltaMs / 1000, MAX_FRAME_SECONDS), "swinging");
    }
    if (this.ended || this.holding || this.drawing) return;
    if (this.settling > 0) {
      this.settling--;
      return;
    }
    const dt = Math.min(deltaMs / 1000, MAX_FRAME_SECONDS);
    if (sharpness() > 1 && this.frames.tooSlow(deltaMs)) this.drawFaster();

    if (!this.photo && !this.extra) this.timeLeft -= dt * this.clockRate;
    const whole = Math.ceil(this.timeLeft);
    if (whole !== this.lastTick) {
      this.lastTick = whole;
      if (whole <= 10 && whole > 0) sound.tick(whole <= 5);
      sound.setIntensity(whole <= 10 ? 1 : 0);
      this.remember();
    }
    if (this.bossWon) {
      if (this.allPaid) this.victoryRest += dt;
      if (this.victoryRest >= VICTORY_REST) {
        this.endLevel("");
        return;
      }
    } else if (this.timeLeft <= 0 && !this.goesOn(dt)) {
      this.endLevel(t("Time's up!"));
      return;
    }
    if (this.finishing && this.allPaid) {
      this.tracker.best("early_finish", this.timeLeft);
      if (this.oneMoreRock()) return;
      this.endLevel(t("Level done!"));
      return;
    }

    if (this.reelBoostLeft > 0) this.reelBoostLeft -= dt;
    if (this.hotThrow && this.hook.state === "swinging") this.hotThrow = false;
    this.brake(dt);
    this.turnHarpoon(dt);
    this.hook.reelBoost = (this.reelBoostLeft > 0 ? this.turboMult : 1) * (this.hotThrow ? HOT_REEL : 1) * (1 + this.momentum.boost);
    if (this.photo) this.photo.keepUp(this.sprites.size);
    else {
      if (!this.bossWon && !this.extra) this.goldRainTick(dt);
      if (!this.extra) this.soilTick(dt);
      this.bossTick(dt);
      if (this.hook.state === "swinging") {
        this.pulled = 0; // the next throw starts afresh
        this.gemJumped = this.conducted = this.dynamoSpent = false;
      } else {
        if (this.bottled) this.uncork();
        if (this.pendingLightning) this.strike();
      }

      this.clock += dt * (1 - Math.min(SLOWEST_CREATURES, this.run.effects.creature_slow));
      this.moveCreatures();
      this.moveGolem(dt);
      this.moveSnake(dt);
      this.moveGoblin(dt);
      this.moveRex(dt);
      this.runBelt(dt);
    }

    // In a photo finish there's nothing left to catch, and a hook that's home hangs still
    const still = (this.photo !== null && this.hook.state === "swinging") || this.ropeIsStuck(dt);
    const { grabbed, delivered, tooHeavy, drilled, bounced, bumped, reached, stuck, snagged } = this.hook.update(still ? 0 : dt, this.withinReach);
    // Input can fire the hook between frames, so compare with where last frame ended.
    if (this.lastHookState === "swinging" && this.hook.state !== "swinging") this.onThrow();
    if (this.lastHookState === "shooting" && this.hook.state !== "shooting") this.turnedAround();
    if (this.hot.size > 0 && this.hook.state === "swinging") this.coolDown();
    if (this.lastHookState !== "swinging" && this.hook.state === "swinging") {
      this.pickUpSpeed(delivered.length > 0);
      if (delivered.length === 0) this.cameBackEmpty();
      if (this.harpooning) this.stowHarpoon();
    }
    this.lastHookState = this.hook.state;
    if (this.extra && !this.watchTheRoof(this.extra, dt)) return this.caveIn(this.extra, delivered);
    for (const item of stuck) snagged.includes(item) ? this.pebbleCaught(item) : this.magnetCaught(item);
    this.startPulls(grabbed, reached);
    if (bounced.length > 0) {
      this.throwBounces += bounced.length;
      this.tracker.best("bounces_in_throw", this.throwBounces);
    }
    if (bounced.length > 0) sound.bounce();
    if (this.hook.state === "reeling" && !still) {
      this.reeled += this.hook.currentReelSpeed * dt;
      if (this.reeled >= 34) {
        this.reeled = 0;
        sound.reelTick(this.reelStrain());
      }
    }
    for (const b of bounced) {
      this.effects.sparkle(b.x, b.y);
      this.effects.dust(b.x, b.y, 0xffe082, 5);
    }
    if (drilled.length > 0) this.struck = true;
    for (const item of drilled) {
      if (this.mineral(item).category === "explosive") this.flyThrough(item);
      else this.shred(item);
    }
    for (const item of bumped) {
      if (this.mineral(item).category !== "explosive") continue;
      this.field = this.field.filter((i) => i !== item);
      this.detonate(item); // a bumper: the hook is already on its way
    }
    if (tooHeavy.length > 0) {
      const armored = tooHeavy.some((item) => this.isHeart(item));
      if (armored && this.goblin) this.hitGoblin();
      else if (!armored || !this.snappedBack) this.popup(armored ? bossWords(this.run.boss!).armored : t("Too heavy!"), "#ff8a80", this.hook.tipX, this.hook.tipY - 30);
      sound.tooHeavy();
      if (armored) this.effects.sparkle(this.hook.tipX, this.hook.tipY);
    }
    if (grabbed.length > 0) {
      this.field = this.field.filter((item) => !grabbed.includes(item));
      this.tearOff(grabbed);
      const along = this.comesAlong(grabbed);
      for (const item of grabbed) {
        this.takeOff(item); // off the snake or the skeleton, if it was on one
        const m = this.mineral(item);
        if (m.category === "explosive") this.detonate(item);
        else if (m.category === "hazard" && !this.run.effects.charm_snakes) this.bite(item);
        else if (m.category === "crystal") this.shatterCrystal(item);
        else {
          this.effects.dust(item.x, item.y, m.category === "rock" ? 0x9e9e9e : 0xc8a27a, 8);
          if (m.category === "rock" && this.run.hook_form === "midas_claw") this.goldify(item);
          if (TREASURE.has(m.category)) this.effects.burst(item.x, item.y, TREASURE_GLOW[m.category] ?? 0xffe082, 5);
          this.fromTheDeep(item);
          this.hookView.caught(item.weight);
          this.miner.jolt();
          sound.grab(m.category === "rock" ? "rock" : item.motion ? "creature" : "treasure");
          const pulledIn = this.dynamoTarget();
          this.grab(item, pulledIn !== null);
          if (pulledIn) this.dynamoStrikes(pulledIn);
          this.jumpToGem(item);
        }
      }
      if (along) this.bringAlong(along);
      if (this.hook.carried.some((item) => this.isHeart(item))) this.bossDefeated();
    }
    this.moveCarried(dt);
    this.callTheMule();
    if (!this.photo) this.updateBoss();
    // (what lightning is still pulling in counts once it's there)
    const there = this.hook.carried.filter((item) => !this.caught.has(item.id) || !this.pulls.has(item.id));
    const carrying = there.length;
    if (carrying > this.comboSeen && carrying >= 2) {
      const latest = there[carrying - 1];
      this.show.combo(carrying, latest.x, latest.y);
    }
    this.comboSeen = carrying;
    if (delivered.length > 0) {
      const jackpot = delivered.length >= 3 && this.run.effects.jackpot_mult > 0;
      this.tracker.best("haul_size", delivered.length);
      if (jackpot) this.tracker.add("jackpots");
      if (delivered.length >= 3) this.show.haul(delivered.length, jackpot);
      this.landedAt = this.time.now;
      if (this.run.transformations.includes("magnetron")) this.magnetView.discharge(HOOK_ORIGIN, delivered.length);
      this.collect(delivered);
    }

    // The claw snaps shut on a load and opens wide as it flies out.
    const grip = this.hook.carried.length > 0 ? 1 : this.hook.state === "shooting" ? 0 : 0.55;
    this.clawGrip += (grip - this.clawGrip) * Math.min(1, dt * (grip > this.clawGrip ? 35 : 9));
    this.companions.update(dt, this.crew);
    this.burnFuses(dt);
    if (this.tremor.dizzy) {
      const { head, hidden } = this.dizzyHead();
      this.tremor.update(dt, this.bossWon ? null : head, hidden && !this.bossWon);
    }
    this.followBounty();
    this.buried?.update(dt);
    this.miner.update(dt, this.hook.state, this.reelStrain(), { x: this.hook.tipX, y: this.hook.tipY }, this.hook.reelBoost);
    this.hotWinch?.update(dt, this.momentum.boost / this.run.effects.momentum_max, this.hook.state === "reeling");
    if (!this.photo) this.ambience.update(dt);
    this.shotClock?.update(dt, this.timeLeft <= BUZZER_SECONDS, this.timeLeft);
    this.show.update(dt, { timeLeft: this.timeLeft, rate: this.clockRate, rush: this.run.effects.rush_bonus > 0 || this.run.effects.buzzer > 0 });
    this.updateHud();
    this.drawHook(dt);
  }

  /** Time is up. Smelling Salts give a few more seconds (once), and an Old Camera waits for the hook and the companions. */
  private goesOn(dt: number): boolean {
    this.timeLeft = 0;
    if (this.extra) return true;
    if (this.photo) return this.photoGoesOn(dt) || this.oneMoreRock();
    const e = this.run.effects;
    const short = this.run.boss !== null || this.run.money < this.run.target;
    if (e.second_wind > 0 && !this.salted && short) {
      this.salted = true;
      this.timeLeft = e.second_wind;
      this.popup(t("Smelling salts!  +{n}s", { n: e.second_wind }), "#80d8ff", HOOK_ORIGIN.x, GROUND_Y + 60, 34);
      this.miner.flinch();
      sound.power();
      return true;
    }
    if (e.photo_finish > 0 && (this.hook.carried.length > 0 || this.companions.busy)) {
      this.takePhoto();
      return true;
    }
    // The last haul may be just what was missing: see what it paid first
    if (IS_DEV && !this.run.boss && this.hook.state === "swinging" && !this.allPaid) return true;
    return this.oneMoreRock();
  }

  // --- One more rock ------------------------------------------------------------------------------

  /** Time is up, and the target is reached: from now on it's your own risk. False if there's no going on. (A hook that's still out is the first extra throw.) */
  private oneMoreRock(): boolean {
    if (!IS_DEV || !canFinish({ ...this.run, money: Math.max(this.run.money, this.banked) })) return false;
    if (this.photo) {
      if (!this.targetReached) this.tracker.add("photo_saves"); // (what it brought is still on its way to the counter)
      this.photo.putAway();
      this.photo = null;
    }
    const extra = (this.extra = new ExtraThrows());
    this.timeLeft = 0;
    this.remember(); // (after a reload, it goes on here)
    this.finishing = false;
    sound.stopMusic();
    this.show.hush();
    this.roof = new Roof(this, this.effects, `${this.run.seed}:${this.run.level}`, ITEM_DEPTH - 0.7);
    this.signs = new PotSigns(this, this.hud.root, FINISH_KEY, () => this.cashOut());
    this.hud.coinTarget = this.signs.potSpot;
    // If something has just arrived, what it paid comes first
    this.time.delayedCall(this.time.now - this.landedAt < 900 ? 900 : 0, () => extra.untouched && !this.ended && this.askForOneMore());
    void this.send(async () => void (extra.state = await this.api.oneMoreRock(this.run.run_id))).then(() => {
      if (!extra.state?.fallen || this.ended) return;
      extra.over = true; // the page was closed while it was coming down
      this.signs?.topple();
      this.endLevel(t("CAVE-IN!"), false);
    });
    if (this.hook.state !== "swinging") extra.thrown();
    if (this.hook.state === "reeling") this.shakeTheRoof(extra);
    return true;
  }

  /** The question, and what's at stake: stays until you answer it. */
  private askForOneMore(): void {
    const title = this.add.text(0, 0, t("One more rock?"), titleStyle(46)).setOrigin(0.5);
    const stakes = this.add.text(0, 42, t("Every throw pays more, but it shakes the roof. If it falls in, the pot is gone."), textStyle(21, "#ffe0b2", { fontStyle: "bold", strokeThickness: 5 })).setOrigin(0.5);
    stakes.setScale(Math.min(1, 900 / stakes.width)); // (half of the screen and a bit)
    this.question = this.add.container(HOOK_ORIGIN.x, GROUND_Y + 62, [title, stakes]).setDepth(HOOK_DEPTH - 1).setScale(0.5 * UI_SCALE).setAlpha(0);
    this.tweens.add({ targets: this.question, alpha: 0.96, scale: UI_SCALE, duration: 320, ease: "Back.out" });
    sound.bell();
  }

  private stopAsking(): void {
    const { question } = this;
    this.question = null;
    if (question) this.tweens.add({ targets: question, alpha: 0, duration: 160, onComplete: () => question.destroy() });
  }

  /** From the hook to the winch, px. */
  private get toTheWinch(): number {
    return Math.hypot(this.hook.tipX - HOOK_ORIGIN.x, this.hook.tipY - HOOK_ORIGIN.y);
  }

  /** An extra throw turned around with what it caught: does the roof hold until it's home? */
  private shakeTheRoof(extra: ExtraThrows): void {
    extra.turn(this.toTheWinch);
    const ids = this.hook.carried.map((item) => item.id).filter((id) => !this.gone.has(id));
    void this.send(async () => {
      extra.answer = await this.api.shakeTheRoof(this.run.run_id, ids);
      extra.state = extra.answer.roof;
    });
  }

  /** Every frame of the extra throws. False when the roof comes down. */
  private watchTheRoof(extra: ExtraThrows, dt: number): boolean {
    extra.tick(dt);
    const { state } = this.hook;
    if (extra.fallsAt(this.toTheWinch, state)) return false;
    if (extra.held(state)) {
      if (extra.answer!.risk >= 0.15) this.popup(t("It held!"), "#b9f6ca", HOOK_ORIGIN.x, GROUND_Y + 62, 28);
      this.remember();
    }
    const words = extra.signs(state);
    const lifting = state !== "reeling" ? 0 : Math.min(1, 0.12 + words.risk * (0.6 + 0.9 * extra.share(this.toTheWinch)));
    this.roof?.update(dt, extra.strain, lifting);
    this.signs?.update(words, extra.ready(state) && this.allPaid);
    return true;
  }

  /** The roof falls in: the hook, what it carries and the pot are under it. What you had before is safe. */
  private caveIn(extra: ExtraThrows, arrived: readonly HookItem[]): void {
    extra.over = true;
    this.ended = true;
    this.stopAsking();
    arrived.forEach((item) => this.removeSprite(item.id));
    const rocks = ["rock_small", "rock_large", "boulder"].flatMap((id) => {
      const rock = this.minerals.get(id);
      return rock ? [0, 1, 2].map((shape) => ({ texture: mineralTexture(this, rock, shape), radius: rock.radius })) : [];
    });
    this.roof?.collapse(rocks, HOOK_DEPTH + 1);
    this.signs?.topple();
    this.miner.flinch();
    const lost = extra.state?.lost ?? 0;
    if (lost > 0) this.time.delayedCall(420, () => this.popup(`-$${lost}`, "#ff8a80", this.signs!.potSpot.x, GROUND_Y + 50, 36));
    this.time.delayedCall(COLLAPSE_MS, () => this.endLevel(t("CAVE-IN!"), false));
  }

  /** Enough: the pot is yours. Not while the hook is out: that throw has to come home first. */
  private cashOut(): void {
    const { extra, signs } = this;
    if (!extra?.ready(this.hook.state) || !signs || this.ended || this.holding || this.drawing || !this.allPaid) return;
    extra.over = true;
    const pot = extra.state!.pot;
    this.stopAsking();
    this.hud.coinTarget = this.hud.moneySpot;
    signs.empty();
    if (pot > 0) {
      sound.cashOut();
      this.miner.cheer(true);
      const total = Math.max(this.run.money, this.banked) + pot;
      this.effects.coins(signs.potSpot.x, signs.potSpot.y, this.hud.coinTarget, 14, () => {
        this.run.money = total;
        this.hud.pulseMoney();
      });
    } else sound.click();
    this.endLevel(pot > 0 ? `${t("Cashed out!")}  +$${pot}` : t("Level done!"));
  }

  /** What's in the pot now, as an answer from the backend says. */
  private potIs(pot: number): void {
    if (this.extra?.state) this.extra.state.pot = pot;
  }

  /** Old Camera: click! The ground is a photograph now. Only what was on its way home still moves. */
  private takePhoto(): void {
    this.hook.comeHome();
    this.show.hush();
    this.magnetView.hush();
    [...this.hook.carried, ...this.airborne].forEach((item, i) => this.sprites.get(item.id)?.setDepth(LIVE_DEPTH + 0.2 + i / 100));
    if (this.hook.carried.some((item) => item.id === this.run.bounty_id)) this.poster?.setDepth(LIVE_DEPTH + 0.3);
    this.photo = new Photo(this, this.tracker.profile.settings, this.sprites.size);
    this.effects.flare(HOOK_ORIGIN.x, GROUND_Y - 60, 260, 0xffffff, 300);
    this.popup(t("Photo finish!"), "#fff3d6", HOOK_ORIGIN.x, GROUND_Y + 70, 40);
    sound.stopMusic();
    sound.shutter();
  }

  /** The hook is home, and what it brought is paid. */
  private get allPaid(): boolean {
    return this.hook.state === "swinging" && this.airborne.size === 0 && this.line.idle;
  }

  /** The target is reached and the player has seen enough. Asks first; then no more throws, and once the hook is home that's it. Pressed again, it's off. */
  private finishEarly(): void {
    if (this.extra) return this.cashOut();
    if (this.ended || this.holding || this.drawing || this.photo || !canFinish(this.run)) return;
    sound.click();
    if (!this.finishing) {
      this.pause({ view: "finish", finish: { secondsLeft: this.timeLeft, go: () => (this.finishing = true) } });
      return;
    }
    this.finishing = false;
    this.updateHud();
  }

  /** Until the hook is home, the companions are done, and everything they brought is paid. */
  private photoGoesOn(dt: number): boolean {
    const done = this.allPaid && !this.companions.busy;
    this.photoRest = done ? this.photoRest + dt : 0;
    return this.photoRest < PHOTO_REST;
  }

  /** What the hook, magnets and glows can still get at: nothing, once the ground is a photo or the boss is beaten. */
  private get withinReach(): HookItem[] {
    if (this.photo || this.bossWon) return [];
    return this.field.filter((item) => !this.hot.has(item.id) && this.canBeHad(item));
  }

  /** Out in the open: not inside a blast, not behind King Rex's ribs, and not in Big Gus's tunnel (or about to burst on his belt). */
  private canBeHad(item: HookItem): boolean {
    if (this.blasts.has(item)) return false;
    if (this.gus) return !this.gus.belt.hidden(item) && !this.gus.belt.spokenFor(item);
    return !(this.rex && (this.isTucked(item) || this.inHeap(item)));
  }

  /** King Rex has just fallen apart: until he's something else, nobody can get hold of his bones. */
  private inHeap(item: HookItem): boolean {
    return this.rex !== null && this.rex.inPieces && item.bone != null;
  }

  /** The companions can have it (they get at some things the hook can't reach). */
  private isFree(item: HookItem): boolean {
    return this.gus ? this.canBeHad(item) : !this.blasts.has(item) && !this.inHeap(item);
  }

  /** More seconds on the clock. Not in a photo finish: that picture is taken. */
  private addTime(seconds: number, words: string, color: string, x: number, y: number, size: number): void {
    if (this.photo || this.extra) return;
    this.timeLeft += seconds;
    this.popup(words, color, x, y, size);
  }

  /** This computer can't keep up: draw fewer pixels from now on (the player can undo it in Options). */
  private drawFaster(): void {
    this.tracker.profile.settings.graphics = "fast";
    saveProfile(this.tracker.profile);
    setGraphics(this.game, "fast");
  }

  /** A throw started (however the hook was fired): count it, and spend a Hot Streak on it. */
  private onThrow(): void {
    if (this.harpoonReady) this.shootHarpoon();
    else sound.throwHook();
    this.primed = false; // that's what it was for
    this.extra?.thrown();
    this.stopAsking();
    this.tracker.add("throws");
    this.throwBounces = 0;
    this.cameAlong = false;
    this.snappedBack = false;
    this.struck = false;
    if (this.hotNext) {
      this.hotNext = false;
      this.hotThrow = true;
    }
  }

  // --- Mule, magpie, brake and the deep -----------------------------------------------------------

  /** The Handbrake is on. */
  private get braking(): boolean {
    return this.primed && this.active?.action === "slow_swing";
  }

  /** Handbrake: the swing slows to a crawl until you throw, now and then a spark flying off the drum. */
  private brake(dt: number): void {
    const on = this.braking;
    if (on && Math.random() < dt * 5) this.effects.sparkle(HOOK_ORIGIN.x + (Math.random() - 0.5) * 30, HOOK_ORIGIN.y - 6 + Math.random() * 10);
    this.hook.swingPace += ((on ? this.active!.params.mult : 1) - this.hook.swingPace) * Math.min(1, dt * BRAKING);
  }

  // --- Harpoon Gun --------------------------------------------------------------------------------

  /** Loaded, and waiting for you to aim and shoot. */
  private get harpoonReady(): boolean {
    return this.primed && this.active?.action === "harpoon";
  }

  /** The hook as it is right now: the run's, or the harpoon. */
  private get hookNow(): HookParams {
    const params = levelHook(this.run.hook, this.run.boss !== null);
    return this.harpoonReady || this.harpooning ? harpoonShot(params) : params;
  }

  /** The harpoon goes in, and the swing stops: from now on it points where the mouse, a finger or the arrow keys say. */
  private loadHarpoon(): void {
    this.hook.params = this.hookNow;
    this.harpoonAim = this.hook.angle;
    this.aimingFinger = null;
    sound.loadHarpoon();
    this.effects.ring(this.hook.tipX, this.hook.tipY, 46, 12, 0xffe082, 260);
    this.explainHarpoon();
    const p = this.input.activePointer;
    if (!p.wasTouch && p.moveTime > 0) this.aimHarpoon(p);
  }

  /** How it's aimed: stays until the shot, a little see-through so it's in nobody's way. */
  private explainHarpoon(): void {
    const words = TOUCH ? t("Slide to aim, let go to shoot") : t("Aim with the mouse, click to shoot");
    this.harpoonHint?.destroy();
    this.harpoonHint = this.add.text(HOOK_ORIGIN.x, GROUND_Y + 62, words, textStyle(27, "#ffe0b2", { fontStyle: "bold", strokeThickness: 5 })).setOrigin(0.5).setDepth(HOOK_DEPTH - 1).setAlpha(0);
    this.tweens.add({ targets: this.harpoonHint, alpha: 0.85, duration: 180 });
  }

  private aimHarpoon(p: Phaser.Input.Pointer): void {
    const [dx, dy] = [p.worldX - HOOK_ORIGIN.x, p.worldY - HOOK_ORIGIN.y];
    if (Math.hypot(dx, dy) < HARPOON_MIN) return;
    const { maxAngle } = this.hook.params;
    this.harpoonAim = Phaser.Math.Clamp(Math.atan2(dx, dy), -maxAngle, maxAngle);
  }

  private turnHarpoon(dt: number): void {
    if (!this.harpoonReady) return;
    const { maxAngle } = this.hook.params;
    const turn = (this.arrows?.RIGHT.isDown ? 1 : 0) - (this.arrows?.LEFT.isDown ? 1 : 0);
    this.harpoonAim = Phaser.Math.Clamp(this.harpoonAim + turn * HARPOON_KEYS * dt, -maxAngle, maxAngle);
    this.hook.point(this.hook.angle + (this.harpoonAim - this.hook.angle) * Math.min(1, dt * HARPOON_TURN));
  }

  /** Off it goes: a crack, smoke at the muzzle, and the winch kicks back. */
  private shootHarpoon(): void {
    this.harpooning = true;
    this.harpoonHint?.destroy();
    this.harpoonHint = null;
    sound.shootHarpoon();
    this.miner.jolt();
    const { x, y } = { x: HOOK_ORIGIN.x + Math.sin(this.hook.heading) * 60, y: HOOK_ORIGIN.y + Math.cos(this.hook.heading) * 60 };
    this.effects.flare(x, y, 46, 0xffe0a0, 160);
    this.effects.dust(x, y, 0xe8e2d8, 9);
  }

  /** It's back: the claw goes on again, and the swing picks up where the harpoon points. */
  private stowHarpoon(): void {
    this.harpooning = false;
    this.hook.params = this.hookNow;
    this.hook.letSwing();
  }

  /** The hook has reached the end of this throw. */
  private turnedAround(): void {
    if (this.extra) this.shakeTheRoof(this.extra);
    this.turned = { x: this.hook.tipX, y: this.hook.tipY };
    if (this.hook.params.emptyReel > 0 && this.hook.carried.length === 0 && this.hook.state === "reeling") {
      sound.boing();
      this.effects.dust(this.turned.x, this.turned.y, 0xd7ccc8, 5);
    }
  }

  /** Momentum: a throw is over, and the next one reels faster, or as slowly as at the start. */
  private pickUpSpeed(haul: boolean): void {
    const change = this.photo ? null : this.momentum.end(haul ? "haul" : this.struck ? "hit" : "empty");
    if (change === "full") {
      sound.power();
      this.popup(t("Full momentum!"), "#ffb74d", HOOK_ORIGIN.x, GROUND_Y + 50, 28);
    } else if (change === "lost") {
      sound.windDown();
      this.popup(t("Momentum lost"), "#cfd8dc", HOOK_ORIGIN.x, GROUND_Y + 50, 24);
    }
  }

  /** Nothing on it: the magpie takes that personally. */
  private cameBackEmpty(): void {
    const { magpie, companion_speed } = this.run.effects;
    if (magpie <= 0 || this.photo || !this.companions.missed(this.turned, 1 + companion_speed)) return;
    sound.chatter();
  }

  private get mulesLeft(): number {
    const { mule_loads, companion_speed } = this.run.effects;
    return Math.max(0, mule_loads * (1 + companion_speed) - this.muleLoads);
  }

  /** Something heavy is on the hook: the mule takes the rope, as long as it has the strength. */
  private callTheMule(): void {
    if (this.hook.hauled || this.hook.state !== "reeling" || this.hook.load <= HEAVY_LOAD || this.mulesLeft === 0) return;
    this.muleLoads++;
    this.hook.hauled = true;
    sound.heehaw();
    const left = this.mulesLeft;
    this.popup(left > 0 ? t("Hee-haw!  ({n} more)", { n: left }) : t("Hee-haw!  (last one)"), "#ffe082", HOOK_ORIGIN.x - 268, GROUND_Y - 146, 24);
  }

  /** Deep Diver: whatever lies below this line is worth more. */
  private get deepValue(): number {
    return this.run.boss ? 0 : this.run.effects.deep_value;
  }

  private markTheDeep(): void {
    if (this.deepValue <= 0) return;
    const g = this.add.graphics().setDepth(ITEM_DEPTH - 3.2);
    g.fillGradientStyle(0x0a1c3a, 0x0a1c3a, 0x0a1c3a, 0x0a1c3a, 0, 0, 0.34, 0.34).fillRect(0, DEEP_Y, GAME_WIDTH, GAME_HEIGHT - DEEP_Y);
    for (let x = 118; x < GAME_WIDTH - 110; x += 34) g.fillStyle(0xffe9b8, 0.3).fillRoundedRect(x, DEEP_Y - 1.5, 18, 3, 1.5);
    for (const x of [62, GAME_WIDTH - 62]) this.add.image(x, DEEP_Y + 6, "fx:deepSign").setScale(1 / ART_SCALE).setOrigin(0.5, 0.94).setDepth(ITEM_DEPTH - 3.1);
  }

  /** Whether it counts as from the deep: it lies there, or something lifted it out (Mine Elevator). */
  private isDeep(item: HookItem): boolean {
    return this.deepValue > 0 && (item.from_deep === true || (this.homes.get(item.id)?.y ?? item.y) >= DEEP_Y);
  }

  /** The Mole Sapper or an earthquake moves something to `to`: out of the deep, it takes the blue light along. */
  private lifted(item: HookItem, to: { x: number; y: number }, by: "mole_sapper" | "seismograph", when: { delay: number; duration: number }): void {
    if (item.y < DEEP_Y || to.y >= DEEP_Y) return;
    item.from_deep = true;
    if (this.deepValue <= 0) return;
    deepLight(this, this.effects, item, when, ITEM_DEPTH - 0.1, () => this.field.includes(item));
    this.time.delayedCall(when.delay + when.duration, () => this.combo(by, "deep_diver", to.x, to.y - item.radius - 70));
  }

  private fromTheDeep(item: HookItem): void {
    if (!this.isDeep(item)) return;
    this.popup(t("Deep!  +{n}%", { n: Math.round(this.deepValue * 100) }), "#9be4ff", item.x, item.y - item.radius - 26, 22);
    this.effects.ring(item.x, item.y, item.radius * 0.7, item.radius * 2.1, 0x9be4ff, 380, 0.7);
  }

  /** Something jumped onto the hook by itself: with a magnet, a bolt shows what pulled it. */
  private magnetCaught(item: HookItem): void {
    const { magnetRadius, lodestoneRadius } = this.hook.params;
    if (magnetRadius <= 0 && lodestoneRadius <= 0) return;
    const sprite = this.sprites.get(item.id);
    const strong = this.run.transformations.includes("magnetron");
    this.magnetView.caught(sprite ?? item, () => ({ x: this.hook.tipX, y: this.hook.tipY }), strong ? 2 : 1);
    sound.magnet(strong);
  }

  /** Orbiting Pebbles: one of them cracks against its find, which takes its place in the ring. */
  private pebbleCaught(item: HookItem): void {
    const { x, y } = this.sprites.get(item.id)?.setDepth(HOOK_DEPTH + 0.3) ?? item; // goes round in front of the claw
    this.effects.dust(x, y, 0xd8cfc0, 12);
    this.effects.sparkle(x, y);
    const ring = this.add.image(x, y, "fx:ring").setDepth(CREATURE_DEPTH + 1).setBlendMode("ADD").setTint(0xffe2b0).setScale(0.15);
    this.tweens.add({ targets: ring, scale: 0.75, alpha: 0, duration: 320, ease: "Quad.out", onComplete: () => ring.destroy() });
    this.popup(t("Pebble catch!"), "#ffe2b0", x, y + 54, 24); // (the haul's count goes above)
    sound.pebble();
  }

  /** Remember where newly grabbed sprites were, so they fly onto the hook instead of jumping. */
  private startPulls(items: readonly HookItem[], lashed: readonly HookItem[]): void {
    for (const item of items) {
      const sprite = this.sprites.get(item.id);
      if (!sprite || Math.hypot(sprite.x - item.x, sprite.y - item.y) < 6) continue;
      this.pulls.set(item.id, { x: sprite.x, y: sprite.y, t: 0, lash: lashed.includes(item) });
    }
  }

  /** Carried sprites follow the hook: pulled in, swinging on the rope, creatures wriggling. */
  private moveCarried(dt: number): void {
    const now = this.time.now;
    this.hook.carried.forEach((item, i) => {
      const sprite = this.sprites.get(item.id);
      if (!sprite) return;
      let { x, y } = item;
      const pull = this.pulls.get(item.id);
      if (pull) {
        pull.t += dt;
        const k = Phaser.Math.Clamp((pull.t - (pull.lash ? LASH_EXTEND : 0)) / (pull.over ?? PULL_SECONDS), 0, 1);
        const e = k * k; // accelerate into the hook
        x = pull.x + (item.x - pull.x) * e;
        y = pull.y + (item.y - pull.y) * e;
        if (k >= 1) this.pulls.delete(item.id);
      }
      if (this.tearing > 0) x += Math.sin(now * 0.09 + i) * 3; // it's about to give
      sprite.setPosition(x, y);
      if (item.motion) {
        // Caught creatures struggle
        const w = Math.sin(now * 0.03 + item.id) * 0.08;
        sprite.setRotation(Math.sin(now * 0.022 + item.id) * 0.4).setScale((1 / ART_SCALE) * (1 + w), (1 / ART_SCALE) * (1 - w));
      } else {
        // Loot sways a little on the rope, more when the hook moves
        const sway = this.hook.state === "swinging" ? 0.04 : 0.12;
        const upright = this.mineral(item).shape === "snake_head" ? -Math.PI / 2 : 0; // hangs by its snout
        sprite.setRotation(upright + Math.sin(now * 0.009 + i * 1.7) * sway);
      }
    });
  }

  /** How hard the miner is cranking: 0 = empty hook, near 1 = a very heavy load. */
  private reelStrain(): number {
    if (this.hook.state !== "reeling") return 0;
    if (this.tearing > 0) return 1;
    const free = this.hook.params.reelSpeed * this.hook.reelBoost;
    return Phaser.Math.Clamp(1 - this.hook.currentReelSpeed / Math.max(1, free), 0, 1);
  }

  /** Collected items shrink into the winch instead of vanishing. */
  private swallow(id: number): void {
    const sprite = this.sprites.get(id);
    this.pulls.delete(id);
    if (!sprite) return;
    this.sprites.delete(id);
    this.tweens.add({
      targets: sprite,
      x: HOOK_ORIGIN.x,
      y: HOOK_ORIGIN.y + 4,
      scale: 0,
      duration: 170,
      ease: "Quad.in",
      onComplete: () => sprite.destroy(),
    });
  }

  private mineral(item: FieldItem): Mineral {
    return this.minerals.get(item.mineral_id)!;
  }

  private toHookItem(item: FieldItem): HookItem {
    const m = this.mineral(item);
    if (item.motion) this.homes.set(item.id, { x: item.x, y: item.y });
    const charmed = m.category === "hazard" && this.run.effects.charm_snakes > 0;
    return {
      ...item,
      small: m.size === "small",
      magnetic: m.size === "small" && m.category === "gold",
      homingTarget: TREASURE.has(m.category) || charmed,
      vacuumable: m.category !== "explosive" && m.category !== "hazard",
      drillable: m.category === "rock",
      brittle: m.brittle || (item.cracked ?? false),
      bursts: m.brittle,
      solid: !charmed && isSolid(m.category, item, this.run.boss, this.run.hook.phase > 0),
      phased: !charmed && isSolid(m.category, item, this.run.boss, true),
      metal: m.category === "gold",
    };
  }

  private makeSprite(item: FieldItem, variant?: "gold"): Phaser.GameObjects.Image {
    const m = this.mineral(item);
    const soft = m.category === "rock" && item.radius < m.radius; // Sandstone
    const key = mineralTexture(this, m, item.id, variant ?? (soft ? "sand" : item.cracked ? "cracked" : undefined));
    const sprite = this.add.image(item.x, item.y, key).setScale(soft ? item.radius / m.radius / ART_SCALE : 1 / ART_SCALE).setDepth(item.motion ? CREATURE_DEPTH : ITEM_DEPTH);
    const boss = this.run.boss;
    if (boss?.burglar && this.isHeart(item)) sprite.setDepth(CREATURE_DEPTH + 0.5).setVisible(false);
    if (boss?.fossil) return sprite.setDepth(ITEM_DEPTH + IN_FRONT); // what he wears he puts in its place himself
    if (m.category === "rock" && !soft && this.run.effects.rock_lighten > 0) sprite.setTint(SANDY); // a boss's armour is as big as ever, but soft
    if (boss?.belt) return sprite;
    if (item.behind != null) sprite.setDepth(CREATURE_DEPTH + 0.5 - item.behind / 10000); // the head on top, then the neck
    else if (boss && isPlate(boss, item)) sprite.setRotation(Math.atan2(item.y - boss.y, item.x - boss.x) + Math.PI / 2);
    return sprite;
  }

  /** Creatures follow their paths (carried ones go where the hook takes them). */
  private moveCreatures(): void {
    for (const item of this.field) {
      if (!item.motion) continue;
      const home = this.homes.get(item.id);
      if (!home) continue;
      const pos = motionAt(home.x, home.y, item.motion, this.clock);
      item.x = pos.x;
      item.y = pos.y;
      const sprite = this.sprites.get(item.id);
      if (!sprite) continue;
      sprite.setPosition(pos.x, pos.y).setFlipX(pos.vx < 0).setRotation(0);
      // A little life: snakes ripple, everything else bobs its step
      const wobble = this.mineral(item).shape === "snake" ? Math.sin(this.clock * 9 + item.id) * 0.06 : Math.abs(Math.sin(this.clock * 8 + item.id)) * 0.05;
      sprite.setScale((1 / ART_SCALE) * (1 + wobble), (1 / ART_SCALE) * (1 - wobble));
    }
  }

  /** The golem's inner plates close ranks where the hook comes from; once its heart is exposed they fall back behind it. */
  private moveGolem(dt: number): void {
    const boss = this.run.boss;
    if (!this.ring || !boss || this.bossWon) return;
    const plates = this.field.filter((item) => guardsHeart(boss, item));
    if (this.ring.update(dt, plates, this.heartOpen)) sound.grind();
    for (const plate of plates) this.sprites.get(plate.id)?.setPosition(plate.x, plate.y).setRotation(Math.atan2(plate.y - boss.y, plate.x - boss.x) + Math.PI / 2);
  }

  /** The boss snake slides on, its stones close up behind it, and it swallows the rocks it reaches. */
  private moveSnake(dt: number): void {
    const boss = this.run.boss;
    if (!this.snake || !boss || this.bossWon) return;
    const head = this.field.find((item) => item.behind === 0);
    const stones = this.field.filter((item) => item.behind != null && item !== head);
    const food = this.field.filter((item) => isFood(boss, item));
    const tail = stones.reduce((far, item) => Math.max(far, item.behind!), 0);
    const { confused } = this.snake.slither;
    closeUp(boss, stones, this.snake.update(dt, tail, food));
    if (this.snake.slither.confused && !confused) this.confuseSnake();
    for (const item of head ? [head, ...stones] : stones) {
      const at = this.snake.slither.at(item.behind!);
      item.x = at.x;
      item.y = at.y;
      const { x, y, heading } = this.snake.at(item.behind!); // where it's drawn: a boot on its tail makes it jump and pull
      const sprite = this.sprites.get(item.id)?.setPosition(x, y).setRotation(heading + (item === head ? this.snake.tilt : 0));
      if (item !== head && !this.growing.has(item.id)) sprite?.setScale(this.snake.bulge(item.behind!) / ART_SCALE);
    }
    if (!head || this.heartOpen) return; // stunned: no appetite
    for (const rock of food) if (Math.hypot(rock.x - head.x, rock.y - head.y) <= head.radius + rock.radius) this.snakeEats(rock, head);
  }

  /** Snake Charmer: a tune, and it has forgotten where it was going. */
  private confuseSnake(): void {
    sound.charm();
    this.miner.jolt();
  }

  /** The snake swallows a rock; if it had lost any stones, one grows at its tail once the lump gets there. */
  private snakeEats(rock: HookItem, head: HookItem): void {
    const snake = this.snake!;
    this.field = this.field.filter((item) => item !== rock);
    const sprite = this.sprites.get(rock.id);
    this.sprites.delete(rock.id);
    if (sprite) {
      sprite.setDepth(CREATURE_DEPTH - 0.6); // into its mouth, under the head
      this.tweens.add({ targets: sprite, x: head.x, y: head.y, scale: 0.35 / ART_SCALE, duration: 200, ease: "Quad.in", onComplete: () => sprite.destroy() });
    }
    snake.gulp();
    this.tracker.add("snake_meals");
    sound.grab("rock");
    this.effects.dust(rock.x, rock.y, 0x9e9e9e, 14);
    const at = this.bossAt;
    void this.send(() => this.api.eat(this.run.run_id, rock.id, at)).then(({ spawned }) => {
      if (this.bossWon || this.ended || spawned.length === 0) return;
      this.popup(bossWords(this.run.boss!).regrow, "#ff8a80", head.x, head.y - 60, 24);
      snake.regrow();
      for (const stone of spawned) {
        const item = this.toHookItem(stone);
        this.field.push(item);
        const grown = this.makeSprite(item).setScale(0);
        this.sprites.set(item.id, grown);
        this.growing.add(item.id);
        this.tweens.add({ targets: grown, scale: 1 / ART_SCALE, delay: ((item.behind ?? 0) / LUMP_SPEED) * 1000, duration: 260, ease: "Back.out", onComplete: () => this.growing.delete(item.id) });
      }
    });
  }

  /** How far a boss snake has slid, a burglar has run, a skeleton has walked or a belt has come: sent with everything the backend judges by position. */
  private get bossAt(): number | undefined {
    if (this.gus) return this.gus.belt.travelled;
    return this.goblin ? this.goblin.heist.at : (this.rex?.travelled ?? this.snake?.slither.travelled);
  }

  // --- Big Gus ----------------------------------------------------------------------------------

  /** His belt runs on, the pieces behind a gap roll up, and three or more alike that touch burst. */
  private runBelt(dt: number): void {
    const boss = this.run.boss;
    if (!this.gus || !boss?.belt) return;
    const { him, belt, conveyor } = this.gus;
    this.braked = this.braking || (this.braked && this.hook.state !== "swinging"); // the belt only starts again once the hook is home
    const still = this.bossWon || this.heartOpen || this.braked;
    if (!this.bossWon) {
      const row = inRow(this.field);
      const before = row.map((piece) => piece.behind!);
      const { meet, fell } = belt.update(dt, row, still);
      const side = belt.state.mirrored ? -1 : 1;
      row.forEach((piece, k) => {
        const { x, y } = belt.at(piece);
        const onUpper = belt.onUpper(piece);
        [piece.x, piece.y] = [x, y];
        const sprite = this.sprites.get(piece.id);
        if (!sprite) return;
        sprite.setPosition(x, y).setVisible(belt.inSight(piece));
        sprite.rotation += ((before[k] - piece.behind!) / piece.radius) * (onUpper ? side : -side); // it rolls along the belt
      });
      for (const group of meet) this.piecesMeet(group);
      if (fell) this.pieceFalls(fell);
    }
    const row = inRow(this.field);
    const aimed = this.hook.state === "swinging" && !this.bossWon && !this.photo ? this.aimedAt : undefined;
    const lit = aimed ? wouldBurst(row, aimed, belt.state.coal, this.run.effects.burst_reach).flat() : [];
    conveyor.update(dt, belt.travelled, belt.jammed ? "jammed" : still || belt.speed === 0 ? "stopped" : belt.hurrying ? "hurrying" : "running", lit, row.filter(belt.inSight));
    if (belt.jammed && Math.random() < dt * 7) {
      const at = Math.random() < 0.7 ? conveyor.edge : belt.at(row[0] ?? { id: 0, mineral_id: "", behind: 0 });
      this.effects.chips(at.x, at.y + 24, 0xffc24a, 2);
    }
    const most = belt.state.pieces - boss.expose_at;
    him.update(dt, Phaser.Math.Clamp((row.length + this.meals - boss.expose_at) / most, 0, 1), this.tremor?.dizzy ?? false);
  }

  /** What the hook would run into first if it flew now. */
  private get aimedAt(): HookItem | undefined {
    return this.firstHit(this.hook.previewPath(this.field, 1500, 20)).target;
  }

  /** The first thing the hook runs into along these points, and at which of them (-1: nothing at all). */
  private firstHit(points: readonly { x: number; y: number }[]): { target?: HookItem; end: number } {
    const { grabRadius } = this.hook.params;
    const there = this.withinReach.filter((item) => !item.phased);
    let target: HookItem | undefined;
    const end = points.findIndex((pt) => (target = there.find((item) => Math.hypot(item.x - pt.x, item.y - pt.y) <= item.radius + grabRadius)));
    return { target, end };
  }

  /** Three or more alike touch: they shake, and as soon as the backend has said what goes with them, they burst. */
  private piecesMeet(group: HookItem[]): void {
    for (const piece of group) {
      const sprite = this.sprites.get(piece.id);
      if (!sprite) continue;
      this.tweens.add({ targets: sprite, scale: sprite.scale * 1.18, duration: BURST_WARNING_MS / 2, yoyo: true, ease: "Sine.out" });
      this.effects.flare(piece.x, piece.y, piece.radius * 2.1, 0xfff0b0, BURST_WARNING_MS, 0.7);
    }
    const at = this.bossAt;
    const since = this.time.now;
    void this.send(() => this.api.burst(this.run.run_id, group[0].id, at)).then((result) => {
      this.time.delayedCall(Math.max(0, BURST_WARNING_MS - (this.time.now - since)), () => this.piecesBurst(group, result));
    });
  }

  /** Gold pays, rock jams the belt, and coal goes up in flames together with its neighbours. */
  private piecesBurst(group: HookItem[], { destroyed_ids, paid, money }: { destroyed_ids: number[]; paid: number; money: number }): void {
    const { gus } = this;
    if (!gus || this.ended) return;
    gus.belt.answered(group);
    const gone = this.field.filter((item) => destroyed_ids.includes(item.id));
    if (gone.length === 0) return;
    this.field = this.field.filter((item) => !gone.includes(item));
    const kind = group[0].mineral_id;
    const coal = kind === gus.belt.state.coal;
    const { category } = this.mineral(group[0]);
    const spot = { x: group.reduce((sum, item) => sum + item.x, 0) / group.length, y: group.reduce((sum, item) => sum + item.y, 0) / group.length };
    for (const item of gone) {
      this.gone.add(item.id);
      const own = this.mineral(item);
      if (!coal && own.category === "gold") {
        this.removeSprite(item.id);
        this.effects.burst(item.x, item.y, 0xffd54f, 12);
        this.effects.flare(item.x, item.y, item.radius * 2.6, 0xffd54f, 260, 0.8);
      } else this.crumble(item);
      if (coal) this.effects.embers(item.x, item.y, item.radius);
    }
    const { chain } = this;
    const now = this.time.now / 1000;
    chain.count = now - chain.at < CHAIN_SECONDS ? chain.count + 1 : 1;
    chain.at = now;
    this.tracker.best("burst_chain", chain.count);
    sound.burst(chain.count);
    if (coal) {
      this.effects.flare(spot.x, spot.y, 190, 0xff8a2e, 340, 0.9);
      this.effects.ring(spot.x, spot.y, 30, 40 + gone.length * 30, 0xffa040, 380);
      sound.pop();
      this.popup(t("Whoosh!"), "#ffb04d", spot.x, spot.y - 56, 28);
    } else if (category === "rock") {
      gus.belt.jam();
      sound.jam();
      this.popup(t("Belt jammed!"), "#cfd8dc", spot.x, spot.y - 56, 28);
    }
    if (paid > 0) this.earn(paid, money, spot.x, spot.y - (coal ? 100 : 48));
    if (chain.count > 1) this.popup(t("Chain x{n}!", { n: chain.count }), "#ffe082", spot.x, spot.y - 140, 30 + 4 * Math.min(4, chain.count));
  }

  /** Handbrake: the belt stops dead, what's in front flies on, and lands on his head. */
  private flingPieces(ids: readonly number[]): void {
    const { gus } = this;
    const flung = this.field.filter((item) => ids.includes(item.id));
    if (!gus || flung.length === 0) return;
    this.field = this.field.filter((item) => !flung.includes(item));
    flung.forEach((piece, k) => {
      this.gone.add(piece.id);
      this.effects.dust(piece.x, piece.y + piece.radius, 0xc8a27a, 8);
      const sprite = this.sprites.get(piece.id);
      this.sprites.delete(piece.id);
      if (!sprite) return;
      gus.him.bonk(sprite, k * 130, (x, y) => {
        this.effects.chips(x, y, this.mineral(piece).category === "gold" ? 0xffd54f : 0x9e9e9e, 8);
        sound.thud();
      });
    });
  }

  /** The front piece drops into his furnace: that keeps his fire going, and more comes out of the pit. */
  private pieceFalls(piece: HookItem): void {
    const { gus } = this;
    if (!gus) return;
    this.field = this.field.filter((item) => item !== piece);
    this.gone.add(piece.id);
    this.meals++;
    const sprite = this.sprites.get(piece.id);
    this.sprites.delete(piece.id);
    if (sprite) {
      gus.him.swallow(sprite, gus.conveyor.edge, () => {
        const { x, y } = this.run.boss!;
        this.effects.embers(x, y, 40);
        sound.munch();
        gus.him.regrow();
      });
    }
    const at = this.bossAt;
    void this.send(() => this.api.eat(this.run.run_id, piece.id, at)).then(({ spawned }) => {
      this.meals--;
      if (this.bossWon || this.ended || spawned.length === 0) return;
      const { x, y } = this.run.boss!;
      this.popup(bossWords(this.run.boss!).regrow, "#ff8a80", x, y - 130, 24);
      for (const more of spawned) {
        const item = this.toHookItem(more);
        gus.belt.add(item, this.field);
        this.field.push(item);
        this.sprites.set(item.id, this.makeSprite(item).setVisible(false)); // still in the pit
      }
    });
  }

  // --- King Rex ---------------------------------------------------------------------------------

  /** King Rex walks on with everything he still wears, and while he rests he looks for his loose bones. */
  private moveRex(dt: number): void {
    const fossil = this.run.boss?.fossil;
    if (!this.rex || !fossil || this.bossWon) return;
    closeUpTail(fossil, this.field);
    const worn = this.wornByRex;
    const stopped = this.rex.update(dt, worn, this.bonesInReach);
    if (this.rex.lashing) this.swat();
    if (this.rex.gaping) this.snap();
    if (dt > 0 && !this.rex.inPieces && this.tearing <= 0 && this.mending === 0 && fallingApart(fossil, this.field)) this.rexFallsApart();
    if (stopped) this.sniff = SNIFF_SECONDS;
    if (this.sniff <= 0) return;
    this.sniff -= dt;
    if (this.sniff <= 0) this.pullBack();
  }

  /** What he has on him, his skull and the amber included. */
  private get wornByRex(): { item: HookItem; sprite: Phaser.GameObjects.Image | undefined }[] {
    return this.field.filter((item) => item.bone != null).map((item) => ({ item, sprite: this.sprites.get(item.id) }));
  }

  /** Only his legs, his tail or his ribs are left: down he comes, and gets up again as something else. */
  private rexFallsApart(): void {
    const rex = this.rex!;
    rex.fallApart(this.wornByRex);
    this.ropeHeld = this.sniff = 0;
    this.popup(t("He's falling apart!"), "#9dffbd", rex.x, this.run.boss!.fossil!.hip_y - 40, 34);
    sound.bones(14);
    this.effects.shake(160, 0.002);
    this.time.delayedCall(330, () => [-120, -30, 60, 150].forEach((dx) => this.effects.dust(rex.x + dx, this.run.boss!.fossil!.hip_y + 235, 0xb58c58, 9)));
    const at = this.bossAt;
    void this.send(() => this.api.change(this.run.run_id, at)).then(({ form, fallen }) => {
      if (this.bossWon || this.ended || !form) return;
      this.run.boss!.fossil!.form = form;
      for (const { id, x, y } of fallen) {
        // The amber rolls out of him
        const amber = this.field.find((item) => item.id === id);
        const sprite = this.sprites.get(id);
        if (!amber) continue;
        this.takeOff(amber);
        [amber.x, amber.y] = [x, y];
        if (!sprite) continue;
        const turns = Math.round((x - sprite.x) / amber.radius / (2 * Math.PI)) * 2 * Math.PI;
        this.tweens.add({ targets: sprite, x, rotation: turns, duration: 500 + Math.abs(x - sprite.x), ease: "Quad.out" });
        this.tweens.add({ targets: sprite, y, duration: 520, ease: "Bounce.out" });
      }
      rex.become(form);
    });
  }

  /** King Rex as a frog, a crab or a dragon: what his steps do. */
  private rexSteps(step: RexStep): void {
    const rex = this.rex!;
    const kind = this.run.boss?.fossil?.form?.kind;
    if (this.bossWon || this.ended || !kind) return;
    const ground = this.run.boss!.fossil!.hip_y + 238;
    if (step === "changed") {
      this.effects.flare(rex.x, rex.skull.y, 190, 0x5dff8f, 420);
      for (let k = 0; k < 8; k++) this.effects.sparkle(rex.x + (Math.random() - 0.5) * 240, rex.skull.y + (Math.random() - 0.5) * 160);
      this.rexCalls(kind);
    } else if (kind === "frog") {
      for (const foot of rex.feet) this.effects.dust(foot.x, ground, 0x8d6e63, step === "off" ? 7 : 12);
      if (step === "off") sound.boing();
      else sound.thud();
    } else if (kind === "crab" && step === "off") {
      this.effects.dust(rex.x, ground, 0x8d6e63, 7);
      sound.scuttle();
    }
  }

  private rexCalls(kind: "frog" | "crab" | "dragon"): void {
    if (kind === "frog") sound.croak();
    else if (kind === "crab") sound.clack(4);
    else sound.gong();
  }

  /** The hook can't move: a bone hasn't come off yet, or King Rex has his teeth in the rope. */
  private ropeIsStuck(dt: number): boolean {
    if (this.tearing > 0) {
      this.tearing -= dt;
      if (this.tearing > 0) return true;
      this.rex?.letGo();
      sound.bones(6);
      this.effects.burst(this.hook.tipX, this.hook.tipY, 0xf0dcb0, 7);
      this.effects.dust(this.hook.tipX, this.hook.tipY, 0xb58c58, 8);
    }
    if (this.ropeHeld <= 0) return false;
    this.ropeHeld = this.rex?.gripping && !this.photo ? this.ropeHeld - dt : 0; // his jaw came off, or he fell apart
    return this.ropeHeld > 0;
  }

  /** Bones he still wears don't just come along: the rope goes tight, and he's dragged along until they tear off. */
  private tearOff(grabbed: HookItem[]): void {
    const fossil = this.run.boss?.fossil;
    const heaviest = Math.max(0, ...grabbed.filter(isOn).map((item) => item.weight));
    if (!this.rex || !fossil || heaviest === 0) return;
    if (this.rex.dazed) return this.rex.letGo(); // he isn't holding on to anything
    this.tearing = (fossil.tear_seconds * heaviest) / (this.hook.params.strength * this.hook.reelBoost);
    this.rex.tugged(this.tearing, this.hook.tipX);
    sound.creak(this.tearing);
  }

  /** Snake Boots and Rubber Band: while the boss is held or dazed, whatever you pull off it takes the next piece with it. */
  private comesAlong(grabbed: HookItem[]): HookItem | null {
    if (this.cameAlong || !(this.snake?.slither.pinned || this.rex?.dazed)) return null;
    const piece = grabbed.find((item) => (item.behind ?? 0) > 0 || isOn(item));
    return piece ? neighbour(piece, this.withinReach, this.hook.params.maxLiftWeight) : null;
  }

  private bringAlong(piece: HookItem): void {
    this.cameAlong = true;
    this.effects.dust(piece.x, piece.y, 0xc8a27a, 8);
    this.effects.burst(piece.x, piece.y, 0xffe082, 8);
    const sprite = this.sprites.get(piece.id);
    if (sprite) this.pulls.set(piece.id, { x: sprite.x, y: sprite.y, t: 0, lash: false });
    this.takeOff(piece);
    piece.weight = 0; // it's loose already, so it doesn't slow the winch down
    this.hook.attach([piece]);
    this.field = this.field.filter((item) => item !== piece);
    this.grab(piece);
  }

  private isTucked(item: HookItem): boolean {
    return this.run.boss !== null && (isTucked(this.run.boss, item, this.field) || (this.mending > 0 && item.bone === BELLY));
  }

  /** One of King Rex's bones, lying around. */
  private isStray(item: HookItem): boolean {
    const fossil = this.run.boss?.fossil;
    return fossil != null && isLooseBone(fossil, item);
  }

  /** Mimic Pup: it runs off with a loose bone, and he never gets that one back. */
  private pupSnatches(bone: HookItem): Phaser.GameObjects.Image | undefined {
    this.field = this.field.filter((item) => item !== bone);
    this.gone.add(bone.id);
    const sprite = this.sprites.get(bone.id);
    this.sprites.delete(bone.id);
    if (sprite) this.tweens.killTweensOf(sprite); // it may still have been falling
    sprite?.setDepth(LIVE_DEPTH + 0.1);
    this.popup(t("Woof! Mine!"), "#ffcc80", bone.x, bone.y - 46, 24);
    sound.bones(2);
    void this.send(() => this.api.companion(this.run.run_id, "pup", bone.id));
    return sprite;
  }

  /** Loose bones he can call back right now. */
  private get bonesInReach(): HookItem[] {
    const fossil = this.run.boss?.fossil;
    if (!this.rex || !fossil || this.rex.inPieces || this.rex.changed || fallingApart(fossil, this.field)) return [];
    const { x } = this.rex;
    return this.field.filter((item) => isLooseBone(fossil, item) && Math.abs(item.x - x) <= fossil.rebuild_reach && hasRoomFor(fossil, item.mineral_id, this.field));
  }

  /** The nearest loose bone flies back to its place. */
  private pullBack(): void {
    const rex = this.rex!;
    const { x } = rex;
    const bone = this.bonesInReach.reduce<HookItem | null>((best, item) => (best && Math.abs(best.x - x) <= Math.abs(item.x - x) ? best : item), null);
    if (!bone || this.mending > 0) return;
    this.field = this.field.filter((item) => item !== bone); // the hook can't have it any more
    this.mending++;
    const at = this.bossAt;
    void this.send(() => this.api.eat(this.run.run_id, bone.id, at)).then(({ destroyed_ids, spawned }) => {
      this.mending--;
      if (this.bossWon || this.ended) return;
      if (destroyed_ids.length === 0) {
        if (!this.gone.has(bone.id)) this.field.push(bone); // he couldn't use it after all
        return;
      }
      const [back] = this.changeBones([{ bone, now: spawned[0] }]);
      rex.welcomeBack(back.id, bone.x, bone.y);
      this.popup(bossWords(this.run.boss!).regrow, "#9dffbd", bone.x, bone.y - 50, 24);
      this.bossBody?.regrow();
      sound.bones(4);
    });
  }

  /** Bones that go on or come off get a new number from the backend, but keep their picture. */
  private changeBones(changes: { bone: HookItem; now: FieldItem }[]): HookItem[] {
    return changes.map(({ bone, now }) => {
      const item = this.toHookItem(now);
      const sprite = this.sprites.get(bone.id);
      this.sprites.delete(bone.id);
      this.gone.add(bone.id);
      this.field = this.field.filter((other) => other !== bone);
      this.field.push(item);
      this.sprites.set(item.id, sprite ?? this.makeSprite(item));
      return item;
    });
  }

  /** A blast shook some of his bones loose: they drop to the ground. Returns the rest of `spawned`. */
  private bonesFall(destroyed: number[], spawned: FieldItem[]): FieldItem[] {
    const fossil = this.run.boss?.fossil;
    const fallen = fossil ? spawned.filter((item) => isLooseBone(fossil, item)) : [];
    if (fallen.length === 0) return spawned;
    const off = destroyed.slice(-fallen.length); // the backend lists them last, in the same order
    fallen.forEach((now, i) => {
      const bone = this.field.find((item) => item.id === off[i]) ?? this.hook.carried.find((item) => item.id === off[i]);
      if (!bone) return this.spawnItems([now], "pop");
      this.hook.drop([bone]);
      this.takeOff(bone);
      this.effects.dust(bone.x, bone.y, 0xb58c58, 8);
      const [item] = this.changeBones([{ bone, now }]);
      const sprite = this.sprites.get(item.id)!.setDepth(ITEM_DEPTH + IN_FRONT);
      this.tweens.add({ targets: sprite, x: item.x, duration: 620, ease: "Quad.out" });
      this.tweens.add({ targets: sprite, y: item.y, rotation: (Math.random() - 0.5) * 2.4, duration: 620, ease: "Bounce.out" });
    });
    sound.bones(3 + fallen.length);
    this.popup(t("{n} loose: reel them in!", { n: fallen.length }), "#ffe082", this.rex!.x, fossil!.hip_y + 60, 26);
    return spawned.filter((item) => !fallen.includes(item));
  }

  /** An item leaves the boss it was part of. */
  private takeOff(item: HookItem): void {
    item.behind = null;
    if (item.bone == null) return;
    const scale = (this.rex?.scaleOf(item.bone) ?? 1) / ART_SCALE;
    if (item.bone === BELLY && this.rex?.changed === "dragon") this.dragonLosesPearl();
    item.bone = null;
    this.sprites.get(item.id)?.clearTint().setScale(scale).setDepth(CREATURE_DEPTH + 0.6);
  }

  /** The amber a dragon was chasing is gone: it stops, and hasn't got a clue. */
  private dragonLosesPearl(): void {
    const rex = this.rex!;
    rex.lose();
    this.popup(t("Huh? Where did it go?"), "#ffe082", rex.skull.x, rex.skull.y - 215, 28);
    sound.charm();
  }

  /** He roars first, so there's a moment to react; what comes after depends on what he still has. */
  private rexAttacks(kind: RexAttack, spawned: FieldItem[]): void {
    const rex = this.rex!;
    const words = { frog: t("CROOOAK!"), crab: t("CLACK CLACK!"), dragon: t("ROOOAR!") };
    if (rex.changed === "frog" || rex.changed === "crab") this.rexCalls(rex.changed);
    else sound.roar();
    this.popup(words[rex.changed ?? "dragon"], "#9dffbd", rex.skull.x, rex.skull.y - 120, 38);
    rex.strike(kind, (landed) => {
      const fossil = this.run.boss?.fossil;
      if (this.bossWon || this.ended || this.photo || !fossil) return;
      if (kind === "stomp") {
        // (the backend has these rocks already, so they come down whatever happened to him in the meantime)
        if (!landed || countOn(fossil, this.field, "leg") === 0) return this.spawnItems(spawned, "fall");
        for (const foot of rex.feet) this.effects.dust(foot.x, foot.y, 0x8d6e63, 16);
        this.effects.shake(180, 0.003);
        sound.explosion();
        this.spawnItems(spawned, "fall");
      } else if (kind === "sweep" && landed) sound.throwHook();
    });
  }

  /** His jaws are open: he snaps at a rope that comes near his head, and holds it for a moment. */
  private snap(): void {
    const rex = this.rex!;
    const fossil = this.run.boss!.fossil!;
    if (this.hook.state === "swinging" || countOn(fossil, this.field, rex.pinching ? "arm" : "jaw") === 0) return;
    const daze = this.run.effects.rope_snap;
    if (!rex.snapAt((spot) => nearestOn(this.hook.path, spot).far, fossil.bite_reach * (daze > 0 ? BAND_REACH : 1))) return;
    this.ropeHeld = daze > 0 ? BAND_STRETCH : fossil.bite_seconds;
    sound.snap();
    if (daze > 0) this.time.delayedCall(BAND_STRETCH * 1000, () => this.twang(daze));
    this.effects.shake(90, 0.0015);
    this.popup(t("He's got your rope!"), "#ff8a80", rex.skull.x, rex.skull.y - 120, 28);
  }

  /** Rubber Band: the rope he bit snaps back at him, and he sees stars. */
  private twang(seconds: number): void {
    const rex = this.rex!;
    if (!rex.gripping || this.bossWon || this.ended || this.photo) return;
    const { x, y } = rex.teeth;
    rex.daze(seconds);
    this.snappedBack = true;
    this.ropeHeld = 0;
    this.sniff = 0;
    this.effects.burst(x, y, 0xffe082, 14);
    this.effects.flare(x, y, 120, 0xfff3b0, 260);
    this.effects.shake(140, 0.0025);
    this.popup(t("TWANG!"), "#ffe082", x, y - 90, 44);
    sound.twang();
  }

  /** His tail whips around: a hook on its way out close to it is knocked back. */
  private swat(): void {
    const fossil = this.run.boss!.fossil!;
    if (this.hook.state !== "shooting") return;
    const { tipX, tipY } = this.hook;
    const tail = this.field.filter((item) => fossil.bones.some((slot) => slot.part === "tail" && slot.id === item.bone));
    if (!tail.some((item) => Math.hypot(item.x - tipX, item.y - tipY) <= fossil.sweep_reach)) return;
    this.hook.comeHome();
    this.effects.burst(tipX, tipY, 0xffe082, 8);
    this.popup(t("Swatted!"), "#ff8a80", tipX, tipY - 34, 26);
    sound.bounce();
  }

  // --- The Nugget Burglar -----------------------------------------------------------------------

  /** The goblin runs on: out of a burrow, to the nugget he's after, into another burrow. */
  private moveGoblin(dt: number): void {
    const goblin = this.goblin;
    if (!goblin) return;
    const him = this.field.find((item) => this.isHeart(item));
    const caught = him ? undefined : [...this.hook.carried, ...this.airborne].find((item) => this.isHeart(item));
    const loot = this.field.find((item) => item.id === goblin.heist.state.target);
    const event = goblin.update(dt, this.sprites.get((him ?? caught)?.id ?? -1), loot);
    if (him) {
      const { x, y } = goblin.heist.position;
      him.x = goblin.heist.hidden ? UNDERGROUND : x;
      him.y = goblin.heist.hidden ? UNDERGROUND : y;
      if (event === "out" || event === "dived") this.effects.dust(x, y, 0x8d6e63, 14);
      if (event === "robbed") this.popup(t("Hey! Mine!"), "#c5e1a5", x, y - 60, 24);
      if (event === "stole" && loot) this.goblinSteals(loot, x, y);
      const counting = goblin.heist.phase === "stuffing" && goblin.heist.baited;
      if (counting && !this.counting) this.popup(t("Ooh, coins!"), "#ffe082", x, y - 60, 24);
      this.counting = counting;
    }
  }

  /** He has stuffed the nugget into his sack. */
  private goblinSteals(loot: HookItem, x: number, y: number): void {
    const at = this.bossAt;
    this.field = this.field.filter((item) => item !== loot); // the hook can't have it any more
    void this.send(() => this.api.steal(this.run.run_id, loot.id, at)).then(({ destroyed_ids, burglar }) => {
      this.setSack(burglar);
      if (destroyed_ids.length === 0) {
        if (!this.gone.has(loot.id)) this.field.push(loot); // no room in his sack
        return;
      }
      this.gone.add(loot.id);
      const sprite = this.sprites.get(loot.id);
      this.sprites.delete(loot.id);
      if (sprite) this.tweens.add({ targets: sprite, x, y: y - 30, scale: 0, duration: 180, ease: "Quad.in", onComplete: () => sprite.destroy() });
      if (loot.mineral_id !== BAIT) this.popup(bossWords(this.run.boss!).regrow, "#ff8a80", x, y - 60, 24);
      sound.pop();
    });
  }

  /** The hook ran into him: it can't lift him yet, but loot falls out of his sack. */
  private hitGoblin(): void {
    this.struck = true;
    const { x, y } = this.goblin!.heist.position;
    const at = this.bossAt;
    this.goblin!.heist.scare();
    this.effects.sparkle(x, y);
    void this.send(() => this.api.hitBurglar(this.run.run_id, at)).then((res) => this.spillLoot(res.spawned, res.burglar));
  }

  /** What a hit or a blast knocked out of his sack flies out of it. Returns the rest of `spawned`. */
  private spillLoot(spawned: FieldItem[], burglar: BurglarState | null): FieldItem[] {
    if (!this.goblin || !burglar) return spawned;
    const lost = Math.max(0, this.goblin.heist.state.sack.length - burglar.sack.length);
    this.setSack(burglar);
    if (lost === 0) return spawned;
    const { x, y } = this.goblin.heist.position;
    this.goblin.heist.scare();
    this.spawnItems(spawned.slice(-lost), "fly", { x, y: y - 20 });
    this.popup(t(lost > 1 ? "Oof! {n} nuggets fell out" : "Oof! {n} nugget fell out", { n: lost }), "#ffe082", x, y - 62, 24);
    sound.yelp();
    return spawned.slice(0, -lost);
  }

  /** The backend says what's in his sack now (where he is on his route is up to us). */
  private setSack(burglar: BurglarState | null): void {
    if (!this.goblin || !burglar) return;
    this.goblin.heist.state = { ...this.goblin.heist.state, sack: burglar.sack, target: burglar.target };
  }

  /** Snake: it bites, the hook yanks back empty, and the clock loses some seconds. */
  private bite(snake: HookItem): void {
    this.hook.drop([snake]);
    this.field.push(snake);
    this.hook.state = "reeling";
    const seconds = this.run.effects.bite_proof > 0 ? 0 : (this.mineral(snake).bite_seconds ?? 0);
    this.timeLeft = Math.max(0, this.timeLeft - seconds);
    this.popup(seconds > 0 ? t("Snake bite!  -{n}s", { n: seconds }) : t("Snake boots: no harm done"), "#ff8a80", this.hook.tipX, this.hook.tipY - 34, 28);
    this.effects.shake(160, 0.004);
    sound.bite();
    this.tracker.add("snake_bites");
    this.miner.flinch();
    const sprite = this.sprites.get(snake.id);
    sprite?.setTint(0xff6e6e);
    this.time.delayedCall(450, () => sprite?.clearTint());
  }

  /** Crystal: it shatters into shards that scatter nearby (the backend decides where). */
  private shatterCrystal(crystal: HookItem): void {
    this.hook.drop([crystal]);
    this.struck = true;
    this.removeSprite(crystal.id);
    this.tracker.add("crystals");
    sound.shatter();
    this.effects.dust(crystal.x, crystal.y, 0xb388ff, 14);
    for (let i = 0; i < 5; i++) this.effects.sparkle(crystal.x + (Math.random() - 0.5) * 40, crystal.y + (Math.random() - 0.5) * 40);
    void this.send(() => this.api.shatter(this.run.run_id, crystal.id)).then(({ shards }) => {
      for (const shard of shards) {
        const item = this.toHookItem(shard);
        this.field.push(item);
        const sprite = this.makeSprite(item).setPosition(crystal.x, crystal.y);
        this.sprites.set(item.id, sprite);
        this.tweens.add({ targets: sprite, x: item.x, y: item.y, duration: 320, ease: "Back.out" });
      }
    });
  }

  private twinkle(): void {
    const shiny = this.field.filter((i) => i.homingTarget && i !== this.buried?.idol);
    if (shiny.length === 0 || this.ended || this.photo) return;
    const item = shiny[Math.floor(Math.random() * shiny.length)];
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * item.radius * 0.7;
    this.effects.sparkle(item.x + Math.cos(a) * d, item.y + Math.sin(a) * d, this.isDeep(item) ? DEEP_BLUE : undefined);
  }

  private send<T>(call: () => Promise<T>): Promise<T> {
    return this.line.send(call);
  }

  /** An answer is overdue: hold the game, clock included, until it's here. */
  private hold(waiting: boolean): void {
    this.holding = waiting;
    this.waitingNotice?.destroy();
    this.waitingNotice = null;
    if (!waiting) return;
    this.waitingNotice = serverNotice(this).setPosition(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(50).setScale(UI_SCALE);
  }

  /** An answer got lost, so the backend is ahead of this screen: go on from the run as the backend has it. */
  private async catchUp(): Promise<void> {
    const before = (this.registry.get("caughtUpAt") as number | undefined) ?? -Infinity;
    if (performance.now() - before < CATCH_UP_EVERY_MS) return this.showError();
    this.registry.set("caughtUpAt", performance.now());
    this.hold(true);
    const saved = this.snapshot();
    try {
      const run = await persist(() => this.api.resumeRun(this.run.run_id), () => undefined); // (it's holding still already)
      if (!this.scene.isActive()) return;
      if (run.status === "playing") this.scene.restart(continueWith(run, saved));
      else this.scene.start(nextScene(run), run); // the answer to "level finished" was the lost one
    } catch {
      this.showError();
    }
  }

  /** How fast the clock runs: Chronomancer slows it down while treasure is on its way up, and it stops when the boss is beaten. */
  private get clockRate(): number {
    if (this.bossWon) return 0;
    return this.photo || this.extra ? 1 : clockRate(this.run.effects.reel_pauses_timer, this.hook.state, this.hook.carried);
  }

  // --- Grab payloads --------------------------------------------------------------------------

  /** Tell the backend about a grab; on-grab enhancements answer. */
  private grab(item: HookItem, dynamo = false): void {
    if (!this.blasts.caught(item)) return; // a blast was faster
    const at = this.bossAt;
    const { blast_on_grab, blast_mult } = this.run.effects;
    const over = blast_on_grab > 0 ? this.blast(item, blast_on_grab * (1 + blast_mult)) : null;
    void this.send(() => this.api.grab(this.run.run_id, item.id, at, dynamo)).then((res) => {
      this.applyGrab(item, res);
      over?.(res.destroyed_ids);
    });
  }

  /** Something blew up here. Call what it returns as soon as the backend has said what's gone. */
  private blast(spot: { x: number; y: number }, radius: number): (destroyed: readonly number[]) => void {
    const rocks = [...this.field, ...this.hook.carried].filter((item) => this.mineral(item).category === "rock");
    const margin = this.run.boss ? 40 : 4; // a snake's stones or the pieces on a belt may still be closing up here
    const over = this.blasts.start({ x: spot.x, y: spot.y }, radius + margin, rocks);
    return (destroyed) => {
      for (const rock of over(destroyed)) if (this.hook.carried.includes(rock)) this.grab(rock);
    };
  }

  private applyGrab(item: HookItem, res: GrabResult): void {
    item.value = res.value;
    this.run.static_charge = res.static_charge;
    this.run.dynamo = res.dynamo;
    if (res.transmuted) this.transmute(item);
    if (res.petrified) this.petrify(item);
    if (this.mineral(item).category === "hazard" && this.run.effects.bite_proof > 0) this.combo("snake_charmer", "snake_boots", item.x, item.y - 70);
    if (res.time_bonus > 0) this.addTime(res.time_bonus, `+${res.time_bonus}s`, "#80d8ff", item.x, item.y - 30, 20);
    this.potIs(res.pot);
    this.payRubble(res.paid, res.money, item);
    if (res.destroyed_ids.length > 0 || res.spawned.length > 0 || this.run.effects.blast_on_grab > 0) {
      // Blasting Cap fires on every grab, so it gets the light version (no shake, no big flash)
      this.effects.minorExplosion(item.x, item.y, this.run.effects.blast_on_grab * (1 + this.run.effects.blast_mult));
      this.tracker.best("blast_rocks", res.destroyed_ids.length);
    }
    for (const [id, value] of Object.entries(res.boosted)) this.shimmer(Number(id), value);
    if (res.cracked_ids.length > 0) this.crack(res.cracked_ids);
    const spawned = this.spillLoot(this.bonesFall(res.destroyed_ids, res.spawned), res.burglar);
    this.removeDestroyed(res.destroyed_ids, { x: item.x, y: item.y });
    if (spawned.length > 0) this.spawnItems(spawned, "pop");
    if (res.echoed) this.popup(t("Echo!"), "#b3e5fc", item.x, item.y - 30, 22);
    if (res.transmuted || res.echoed || Object.keys(res.boosted).length > 0) sound.sparkle();
    if (res.lightning) this.pendingLightning = true;
  }

  /** Rock Hammer: the plates next to the one that came off crack. */
  private crack(ids: number[]): void {
    for (const id of ids) {
      const plate = this.field.find((item) => item.id === id);
      if (!plate) continue;
      plate.cracked = plate.brittle = true;
      const sprite = this.sprites.get(id)?.setTexture(mineralTexture(this, this.mineral(plate), id, "cracked"));
      if (sprite) this.tweens.add({ targets: sprite, x: sprite.x + 3, duration: 35, yoyo: true, repeat: 4 });
      this.effects.chips(plate.x, plate.y, 0xbdb5a8, 6);
    }
    sound.crack();
  }

  /** Alchemist's Touch: the nugget becomes a gem. */
  private transmute(item: HookItem): void {
    this.sprites.get(item.id)?.setTexture(mineralTexture(this, this.mineral(item), item.id, "gem"));
    for (let i = 0; i < 6; i++) this.effects.sparkle(item.x + (Math.random() - 0.5) * 30, item.y + (Math.random() - 0.5) * 30);
    this.popup(t("Transmuted!  ${n}", { n: item.value }), "#80deea", item.x, item.y - 34, 22);
  }

  /** Alchemist's Touch, the other way: the nugget turns to stone (worth and counted as a rock). */
  private petrify(item: HookItem): void {
    item.petrified = true;
    this.sprites.get(item.id)?.setTexture(mineralTexture(this, this.mineral(item), item.id, "rock"));
    this.effects.dust(item.x, item.y, 0x9e9e9e, 12);
    sound.grab("rock");
    this.popup(t("Turned to stone!  ${n}", { n: item.value }), "#bcaaa4", item.x, item.y - 34, 22);
  }

  /** Prism Claw: a nugget shimmers and is worth more this level. */
  private shimmer(id: number, value: number): void {
    const item = this.field.find((i) => i.id === id);
    if (!item) return;
    item.value = value;
    this.sprites.get(id)?.setTint(0xfff9c4);
    for (let i = 0; i < 3; i++) this.effects.sparkle(item.x + (Math.random() - 0.5) * 20, item.y + (Math.random() - 0.5) * 20);
  }

  // --- Lightning: every bolt pulls treasure in ------------------------------------------------

  /** Treasure that lightning can pull onto the hook, nearest first. */
  private pullable(from: { x: number; y: number }): HookItem[] {
    const max = this.hook.params.maxLiftWeight;
    return nearestFirst(from, this.withinReach, (item) => LIFTABLE_TREASURE.has(this.mineral(item).category) && item.weight <= max);
  }

  /** Superconductor: the treasure that a bolt which hit `struck` leaps on to. */
  private leap(struck: HookItem): HookItem | null {
    const reach = this.run.effects.conduct;
    return reach > 0 ? leapFrom(struck, this.pullable(struck), reach) : null;
  }

  /**
   * A bolt strikes `first` and pulls it onto the hook. With Superconductor it leaps on to another treasure, once
   * a throw. False if lightning has pulled in all it can on this throw.
   */
  private pullIn(first: HookItem, from: () => { x: number; y: number }, { size = 1.15, delay = 0 }: BoltLook = {}): boolean {
    if (this.pulled >= MAX_PULLS || this.hook.state === "swinging") return false;
    const next = this.conducted || this.pulled + 1 >= MAX_PULLS ? null : this.leap(first);
    if (next) this.conducted = true;
    const targets = next ? [first, next] : [first];
    this.pulled += targets.length;
    this.tracker.add("lightning_pulls", targets.length);
    if (this.gus) {
      const ids = targets.filter((target) => target.behind != null).map((target) => target.id);
      const at = this.bossAt;
      if (ids.length > 0) void this.send(() => this.api.unload(this.run.run_id, ids, at)); // so the backend closes the gap as well
    }
    let last = from;
    targets.forEach((target, i) => {
      const spot = { x: target.x, y: target.y };
      const wait = delay + i * LEAP_SECONDS;
      void this.storm.bolt(last, () => spot, { size: i === 0 ? size : 1.15, delay: wait });
      last = () => spot;
      const sprite = this.sprites.get(target.id);
      // The bolt gets there first, and then the farther it is, the longer it takes
      const over = Phaser.Math.Clamp(Math.hypot(spot.x - this.hook.tipX, spot.y - this.hook.tipY) / PULL_SPEED, PULL_SECONDS, 0.45);
      if (sprite) this.pulls.set(target.id, { x: sprite.x, y: sprite.y, t: -0.12 - wait, lash: false, over });
      this.takeOff(target);
      this.caught.add(target.id);
      if (i > 0) this.time.delayedCall(wait * 1000, () => sound.zap());
    });
    this.hook.attach(targets);
    this.field = this.field.filter((item) => !targets.includes(item));
    return true;
  }

  /** Static Charge: lightning pulls the nearest treasure onto the hook. */
  private strike(): void {
    const { tipX, tipY } = this.hook;
    const [target] = this.pullable({ x: tipX, y: tipY });
    if (!target || !this.pullIn(target, () => ({ x: this.hook.tipX, y: this.hook.tipY }))) return;
    this.pendingLightning = false;
    sound.zap();
    this.popup(t("Lightning!"), "#b3e5fc", tipX, tipY - 40, 26);
    this.tracker.add("lightning");
  }

  /** Gem Spark: once a throw, a gem on the hook sends a bolt to the nearest other gem. */
  private jumpToGem(gem: HookItem): void {
    const reach = this.run.effects.gem_lightning;
    if (reach <= 0 || this.gemJumped || this.photo || !isGem(this.mineral(gem))) return;
    const next = this.pullable(gem).find((item) => isGem(this.mineral(item)));
    if (!next || Math.hypot(next.x - gem.x, next.y - gem.y) > reach || !this.pullIn(next, () => gem)) return;
    this.gemJumped = true;
    sound.zap();
    this.popup(t("Gem spark!"), "#b3e5fc", next.x, next.y + 58, 24); // (the haul's count goes above)
  }

  /** Dynamo: what it pulls in if it lets go now (it's full, and there's treasure around the hook). */
  private dynamoTarget(): HookItem | null {
    const { dynamo } = this.run.effects;
    if (dynamo <= 0 || this.run.dynamo < dynamo || this.dynamoSpent || this.photo || this.pulled >= MAX_PULLS || this.hook.state === "swinging") return null;
    const tip = { x: this.hook.tipX, y: this.hook.tipY };
    return bestAround(tip, this.pullable(tip));
  }

  /** The winch lets go of all it has made: down the rope, and from the hook to the treasure. */
  private dynamoStrikes(target: HookItem): void {
    this.dynamoSpent = true;
    this.run.dynamo = 0;
    const tip = () => ({ x: this.hook.tipX, y: this.hook.tipY });
    sound.thunder();
    this.effects.ring(HOOK_ORIGIN.x, HOOK_ORIGIN.y, 10, 80, 0x8fd0ff, 420);
    this.effects.flare(HOOK_ORIGIN.x, HOOK_ORIGIN.y, 90, 0x9bdcff, 320);
    void this.storm.bolt(() => HOOK_ORIGIN, tip, { size: 1.5 });
    this.popup(t("Dynamo!"), "#b3e5fc", target.x, target.y + 58, 24);
    this.pullIn(target, tip, { size: 1.5, delay: 0.1 });
  }

  /** Storm Cloud: down it comes. */
  private cloudStrikes(item: HookItem, from: { x: number; y: number }): void {
    if (this.pullIn(item, () => from, { size: 1.8 })) sound.thunder();
  }

  /** Storm in a Bottle: on the first throw of a level, out it comes. */
  private uncork(): void {
    this.bottled = false;
    const near = this.pullable(HOOK_ORIGIN);
    const target = near.find((item) => isGem(this.mineral(item))) ?? near[0];
    if (!target) return;
    const sky = { x: target.x + (Math.random() - 0.5) * 160, y: -30 };
    this.hud.hop("storm_bottle");
    if (this.pullIn(target, () => sky, { size: 1.8 })) sound.thunder();
  }

  /** What a Thunderbolt would go through right now. */
  private boltAhead(): BoltPath<HookItem> {
    const treasure = new Set(this.pullable(HOOK_ORIGIN));
    const kind = (item: HookItem) => (this.isRock(item) ? "rock" : this.isHeart(item) ? "wall" : treasure.has(item) ? "treasure" : null);
    return boltPath({ x: HOOK_ORIGIN.x, y: HOOK_ORIGIN.y }, this.hook.angle, this.withinReach, kind, { width: GAME_WIDTH, height: GAME_HEIGHT });
  }

  /** Thunderbolt: it leaves the hook, every rock in its way bursts, and what it caught flies up to the winch. */
  private throwBolt({ rocks, treasure, end }: BoltPath<HookItem>, caught: readonly HookItem[]): { hit: Promise<void>; home: Promise<void> } {
    this.field = this.field.filter((item) => !rocks.includes(item) && !caught.includes(item)); // nothing else can have them now
    for (const rock of rocks) this.gone.add(rock.id);
    for (const item of caught) this.takeOff(item);
    this.miner.jolt();
    sound.thunder();
    const tip = { x: this.hook.tipX, y: this.hook.tipY };
    this.effects.flare(tip.x, tip.y, 90, 0x9bdcff, 300);
    const hit = this.storm.bolt(() => tip, () => treasure ?? end, { size: 1.8 });
    void hit.then(() =>
      rocks.forEach((rock, i) =>
        this.time.delayedCall(i * 45, () => {
          this.crumble(rock);
          this.effects.flare(rock.x, rock.y, rock.radius * 2.4, 0x9bdcff, 260);
          sound.grab("rock");
        }),
      ),
    );
    const flights = caught.map(async (item, i) => {
      if (i > 0) {
        const spot = { x: item.x, y: item.y };
        void this.storm.bolt(() => caught[i - 1], () => spot, { delay: i * LEAP_SECONDS });
        this.time.delayedCall(i * LEAP_SECONDS * 1000, () => sound.zap());
      }
      await hit;
      await this.flyUp(item, 120 + i * LEAP_SECONDS * 1000);
    });
    return { hit, home: Promise.all(flights).then(() => undefined) };
  }

  /** Lightning (or a stroke of luck) yanks something out of the ground, all the way up to the winch. */
  private flyUp(item: HookItem, delay: number, lucky = false): Promise<void> {
    const from = { x: item.x, y: item.y };
    if (!lucky) this.caught.add(item.id);
    this.airborne.add(item);
    this.sprites.get(item.id)?.setDepth(HOOK_DEPTH - 0.5);
    return new Promise((resolve) =>
      this.tweens.addCounter({
        from: 0,
        to: 1,
        delay,
        duration: (260 + Math.hypot(from.x - HOOK_ORIGIN.x, from.y - HOOK_ORIGIN.y) * 0.3) * (lucky ? 1.35 : 1),
        ease: "Quad.in",
        onUpdate: (tween) => {
          const k = tween.getValue() ?? 1;
          item.x = from.x + (this.hook.tipX - from.x) * k;
          item.y = from.y + (this.hook.tipY - from.y) * k;
          this.sprites.get(item.id)?.setPosition(item.x, item.y).setRotation(k * 2.5);
          if (lucky) this.effects.sparkle(item.x + (Math.random() - 0.5) * item.radius, item.y + (Math.random() - 0.5) * item.radius, 0xffe082);
        },
        onComplete: () => {
          this.airborne.delete(item);
          this.effects.sparkle(item.x, item.y);
          resolve();
        },
      }),
    );
  }

  /** What lightning has caught: crackling on the hook, or still on its way to it. */
  private stormScene(): StormScene {
    const tip = { x: this.hook.tipX, y: this.hook.tipY };
    const flying = this.hook.carried.filter((item) => this.pulls.has(item.id));
    const at = (item: HookItem) => this.sprites.get(item.id) ?? item;
    const caught = this.hook.carried.filter((item) => this.caught.has(item.id)).map((item) => ({ id: item.id, radius: item.radius, x: at(item).x, y: at(item).y }));
    const pulling = flying.filter((item) => this.caught.has(item.id) && this.pulls.get(item.id)!.t >= 0).map(at);
    const struck = [...this.airborne].filter((item) => this.caught.has(item.id));
    return {
      caught: [...caught, ...struck],
      pulling: [...pulling, ...struck].map((to) => ({ from: tip, to })),
      conductor: this.run.transformations.includes("superconductor") ? { tip, state: this.hook.state } : null,
    };
  }

  // --- Collecting -----------------------------------------------------------------------------

  /** Everything a throw brought back goes to the backend together, and pays out one item after the other. */
  /** Items are home: they pay (`home`: once they are; the backend hears about it now, in case time runs out). */
  private collect(items: HookItem[], home?: Promise<void>): void {
    const textures = items.flatMap((item) => this.sprites.get(item.id)?.texture.key ?? []);
    const arrive = () => items.forEach((item) => this.swallow(item.id));
    if (home) void home.then(arrive);
    else arrive();
    const at = this.bossAt;
    const timeLeft = this.timeLeft;
    const pay = async () => {
      const ids = items.map((item) => item.id).filter((id) => !this.gone.has(id));
      if (this.extra?.answer?.holds === false) return []; // the roof came down on it
      return ids.length > 0 ? (await this.api.haul(this.run.run_id, ids, items.length, at, timeLeft)).items : [];
    };
    void this.send(pay).then(async (paid) => {
      if (home) await home;
      if (paid.some((res) => res.swallowed)) {
        items.forEach((item) => this.gone.add(item.id));
        this.eatenWhole(textures, paid.reduce((sum, res) => sum + res.eaten, 0));
        return;
      }
      if (paid.some((res) => res.buzzer)) this.beatTheBuzzer();
      const gems = this.run.gem_bonuses;
      paid.forEach((res, i) => {
        const item = items.find((other) => other.id === res.item_id)!;
        this.trackHaul(item, res);
        this.applyCollect(res);
        if (this.run.effects.mimic_rocks > 0 && this.countsAs(item) === "rock") {
          const chest = res.bonus_reason.includes("Mimic Pup") || res.trinket !== null;
          this.companions.feedPup(chest);
          if (chest && this.run.effects.chest_gold > 0) this.combo("mimic_pup", "skeleton_key", HOOK_ORIGIN.x, GROUND_Y + 190);
        }
        const wait = i * PAYOUT_GAP_MS + (res.coin ? FLIP_MS : 0);
        if (res.coin) this.time.delayedCall(i * PAYOUT_GAP_MS, () => this.flipCoin(res.coin === "heads", i));
        if (wait === 0) this.showPayout(res, items.length);
        else this.time.delayedCall(wait, () => this.showPayout(res, items.length));
      });
      this.gemsGrew(grownGems(gems, this.run.gem_bonuses));
    });
  }

  /** Buzzer Beater: home in time, and it pays double. */
  private beatTheBuzzer(): void {
    sound.buzzer();
    this.shotClock?.beaten();
    this.popup(t("BUZZER BEATER! x2"), "#ff8a65", HOOK_ORIGIN.x, GROUND_Y + 60, 34);
    if (this.photo) this.combo("buzzer_beater", "old_camera", HOOK_ORIGIN.x, GROUND_Y + 190);
  }

  /** The Sandworm swallowed the whole throw: it goes from the winch straight down its throat, and nothing is paid. */
  private eatenWhole(textures: readonly string[], worth: number): void {
    this.hookView.swallow();
    this.tracker.add("hauls_eaten");
    this.miner.flinch();
    sound.gulp();
    textures.forEach((texture, i) => {
      const loot = this.add.image(HOOK_ORIGIN.x, HOOK_ORIGIN.y, texture).setDepth(HOOK_DEPTH + 0.5).setScale(0.8 / ART_SCALE);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        delay: i * 70,
        duration: 240,
        ease: "Quad.in",
        onUpdate: (tween) => {
          const k = tween.getValue() ?? 1;
          const { tipX, tipY } = this.hook; // its mouth keeps moving
          loot.setPosition(HOOK_ORIGIN.x + (tipX - HOOK_ORIGIN.x) * k, HOOK_ORIGIN.y + (tipY - HOOK_ORIGIN.y) * k).setScale((0.8 - 0.55 * k) / ART_SCALE);
        },
        onComplete: () => loot.destroy(),
      });
    });
    this.popup(t("GULP! The worm ate it all  -${n}", { n: worth }), "#ff8a80", HOOK_ORIGIN.x, GROUND_Y + 100, 32);
  }

  /** What an item changed: the run, the hook, the field. */
  private applyCollect(res: CollectResult): void {
    this.potIs(res.pot);
    this.banked = Math.max(this.banked, res.money);
    this.run.crit_chance = res.crit_chance;
    this.run.gold_rush_items = res.gold_rush_items;
    this.run.effects = res.effects;
    this.run.shrine = res.shrine;
    this.run.dynamo = res.dynamo;
    this.run.hauls = res.hauls;
    this.run.kinds = res.kinds;
    this.run.gem_bonuses = res.gem_bonuses;
    this.run.first_haul_done = true;
    if (res.time_bonus > 0) this.addTime(res.time_bonus, `+${res.time_bonus}s`, "#80d8ff", HOOK_ORIGIN.x - 90, GROUND_Y - 20, 22);
    if (res.bounty) this.bountyPaid();
    if (JSON.stringify(res.hook) !== JSON.stringify(this.run.hook)) {
      this.run.hook = res.hook;
      this.hook.params = this.hookNow;
    }
    const fresh = res.transformations.filter((id) => !this.run.transformations.includes(id));
    this.run.transformations = res.transformations;
    if (fresh.length > 0) {
      this.registry.set("formsSeen", { run: this.run.run_id, ids: [...res.transformations] });
      this.hud.setTransformations(this.transformationBadges());
      this.miner.wear(res.transformations);
      fresh.forEach((id, i) => this.time.delayedCall(i * 2800, () => this.banner(id)));
    }
    if (res.trinket) {
      this.run.trinkets.push(res.trinket.id);
      this.run.equipped = res.equipped;
      this.trinketDefs.set(res.trinket.id, res.trinket);
      this.trackBuild();
      this.showBuild();
      const { id } = res.trinket;
      this.show.trinket(id, gradeColor(res.trinket), this.hud.iconSpot(id), () => this.hud.hop(id));
    }
    if (res.charges_added > 0) for (const id of Object.keys(this.run.active_charges)) this.run.active_charges[id] += res.charges_added;
    if (res.refilled) this.run.active_charges[res.refilled] = (this.run.active_charges[res.refilled] ?? 0) + 1;
    if (res.hot) this.hotNext = true;
    if (res.destroyed_ids.length > 0) this.knockout(res.destroyed_ids);
    const grown = res.spawned.filter((i) => this.mineral(i).category === "crystal");
    if (grown.length > 0) this.spawnItems(grown, "pop");
    const fountain = res.spawned.filter((i) => !grown.includes(i));
    if (fountain.length > 0 && !this.photo) {
      this.spawnItems(fountain, "fly");
      this.popup(t("Coin Fountain!"), "#ffe082", HOOK_ORIGIN.x, GROUND_Y + 50, 24);
      this.time.delayedCall(650, () => this.waterTheSoil("coin_fountain", 0.5));
    }
  }

  /** The row of gems under the money: what each kind adds up to. */
  private showGems(): void {
    this.hud.setGems(gemBadges(this.run.gem_bonuses, this.run.crits_disabled), this.minerals);
  }

  /** A gem helps for the rest of the run: say what these gave, and count it in the row under the money. */
  private gemsGrew(bonuses: readonly GrownGem[]): void {
    if (bonuses.length > 0) this.showGems();
    bonuses.forEach((bonus, i) => {
      if (bonus.stat === "crit_chance" && this.run.crits_disabled) return;
      this.hud.gemGrew(bonus.stat);
      this.popup(gainLine(bonus), GEM_COLOR[bonus.stat], HOOK_ORIGIN.x + 60, GROUND_Y + 64 + i * 36, 22);
    });
  }

  /** What an item paid: words above the winch, and coins flying to the money counter. */
  private showPayout(res: CollectResult, haulSize: number): void {
    const arrive = () => {
      if (res.value > 0) sound.coin(res.value);
      this.run.money = Math.max(this.run.money, res.money); // a blast may have paid in the meantime
      this.coinsLanded();
      this.checkTycoon();
      this.checkTargetReached();
    };
    let y = GROUND_Y - 55;
    if (res.trinket) {
      const bagged = !res.equipped.includes(res.trinket.id);
      this.popup(t(bagged ? "Trinket: {name}!  (in your bag)" : "Trinket: {name}!", { name: res.trinket.name }), "#e1bee7", HOOK_ORIGIN.x, y, 30);
      y -= 36;
    }
    if (!res.trinket || res.value > 0) {
      const eaten = res.eaten > 0 ? `  ${t("(worm ate ${n})", { n: res.eaten })}` : "";
      const lucky = res.lucky ? `${t("LUCKY SEVEN x3!")}  ` : "";
      const jackpot = lucky !== "" || (haulSize >= 3 && res.effects.jackpot_mult > 0);
      if (jackpot || res.value >= CHEER_VALUE * 2) sound.fanfare();
      if (res.critical) {
        sound.crit();
        this.show.critical();
      }
      const times = this.extra?.state && this.extra.state.pay > 1 ? `  x${this.extra.state.pay}` : "";
      if (res.critical) this.popup(`${lucky}${t("CRITICAL x{n}!", { n: 2 + res.effects.crit_mult })}  +$${res.value}${eaten}${times}`, "#ff80ab", HOOK_ORIGIN.x + 50, y, 30);
      else this.popup(`${lucky}+$${res.value}${eaten}${times}`, jackpot ? "#ffd54f" : "#b9f6ca", HOOK_ORIGIN.x + 50, y, jackpot ? 32 : 28);
      y -= 36;
    }
    if (res.bonus_reason.includes("Golden egg")) this.companions.layEgg(this.hud.coinTarget, () => this.hud.pulseMoney());
    if (res.bonus > 0) {
      this.popup(`${bonusReason(res.bonus_reason)}${res.lucky ? " x3" : ""}  +$${res.bonus}`, "#ffe082", HOOK_ORIGIN.x - 60, y, 24);
      y -= 32;
    }
    if (res.charges_added > 0) {
      if (this.active) this.popup(`+${res.charges_added} ${this.active.name}!`, "#ffab91", HOOK_ORIGIN.x, y, 22);
      y -= 30;
    }
    if (res.refilled) {
      this.popup(t("Crit Cascade: +1 {name}", { name: this.upgradeDefs.get(res.refilled)?.name ?? res.refilled }), "#ffab91", HOOK_ORIGIN.x, y, 22);
      y -= 30;
    }
    if (res.hot) {
      sound.power();
      this.popup(t("Hot streak! Next throw x3 reel"), "#ff9e80", HOOK_ORIGIN.x, y, 24);
    }

    if (res.value >= CHEER_VALUE || res.trinket) this.miner.cheer(res.value >= HAT_VALUE || res.trinket !== null || res.critical);
    if (res.value > 0) {
      const coins = Math.min(res.critical || res.lucky ? 16 : 10, Math.max(2, Math.round(res.value / 60)));
      this.effects.coins(HOOK_ORIGIN.x, HOOK_ORIGIN.y, this.hud.coinTarget, coins, arrive);
    } else {
      arrive();
    }
  }

  /** Gambler's Coin: it goes up spinning, comes down, and shows which side it fell on. */
  private flipCoin(heads: boolean, nth: number): void {
    const x = HOOK_ORIGIN.x - 232 - (nth % 4) * 58;
    const floor = GROUND_Y - 34;
    const { flip_win, flip_loss } = this.run.effects;
    const size = 0.62;
    const coin = this.add.image(x, floor, "fx:coin:heads").setDepth(34).setScale(size);
    sound.flip();
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: FLIP_MS,
      onUpdate: (tween) => {
        const k = tween.getValue() ?? 1;
        const turn = Math.cos(k * Math.PI * 8);
        coin.setTexture(k < 1 && turn < 0 ? "fx:coin:tails" : "fx:coin:heads").setScale(size, size * Math.max(0.08, Math.abs(turn))).setY(floor - Math.sin(k * Math.PI) * 88);
      },
      onComplete: () => {
        coin.setTexture(heads ? "fx:coin:heads" : "fx:coin:tails").setY(floor);
        sound.landed(heads);
        if (heads) {
          this.effects.burst(x, floor, 0xffe082, 9);
          this.tweens.add({ targets: coin, scale: { from: size * 1.45, to: size }, duration: 260, ease: "Back.out" });
        } else this.tweens.add({ targets: coin, angle: { from: -16, to: 0 }, scale: { from: size * 0.85, to: size }, duration: 320, ease: "Elastic.out" });
        this.popup(heads ? t("Heads!  +{n}%", { n: Math.round(flip_win * 100) }) : t("Tails...  -{n}%", { n: Math.round(flip_loss * 100) }), heads ? "#ffe082" : "#b0bec5", x, floor - 46, 20);
        this.tweens.add({ targets: coin, alpha: 0, y: floor - 14, delay: 620, duration: 260, onComplete: () => coin.destroy() });
      },
    });
  }

  /** Knockout Coin: a coin flies from the winch and knocks a rock out of the field. */
  private knockout(ids: number[]): void {
    for (const id of ids) {
      const rock = this.field.find((i) => i.id === id);
      if (!rock) continue;
      const coin = this.add.image(HOOK_ORIGIN.x, HOOK_ORIGIN.y, "fx:coin").setDepth(HOOK_DEPTH).setScale(0.67 * UI_SCALE);
      this.tweens.add({ targets: coin, angle: 540, x: rock.x, y: rock.y, duration: 260, ease: "Quad.in", onComplete: () => coin.destroy() });
    }
    this.time.delayedCall(260, () => this.removeDestroyed(ids, HOOK_ORIGIN));
    ids.forEach((id) => this.gone.add(id));
  }

  /** Tycoon: every $1,000 earned this level adds a few seconds. */
  private checkTycoon(): void {
    const per = this.run.effects.time_per_1000;
    if (per <= 0) return;
    const due = Math.floor((this.run.money - this.levelStartMoney) / 1000);
    if (due <= this.tycoonPaid) return;
    const seconds = (due - this.tycoonPaid) * per;
    this.tycoonPaid = due;
    this.addTime(seconds, t("Tycoon +{n}s", { n: seconds }), "#ffd54f", (UI_WIDTH - 180) * UI_SCALE, 150 * UI_SCALE, 28);
  }

  // --- Bounties and companions ------------------------------------------------------------------

  /** Bounty Board: a poster hangs over the treasure that's wanted. */
  private pinBounty(): void {
    const wanted = this.field.find((item) => item.id === this.run.bounty_id);
    if (!wanted) return;
    const paper = this.add.image(0, 0, "fx:poster").setScale(1 / ART_SCALE);
    this.poster = this.add.container(wanted.x, wanted.y, [paper]).setDepth(CREATURE_DEPTH + 1);
    this.tweens.add({ targets: paper, angle: { from: -5, to: 5 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  }

  private followBounty(): void {
    if (!this.poster) return;
    const wanted = this.field.find((item) => item.id === this.run.bounty_id) ?? this.hook.carried.find((item) => item.id === this.run.bounty_id);
    if (wanted) this.poster.setPosition(wanted.x, wanted.y - wanted.radius - 24);
    else if (this.gone.has(this.run.bounty_id ?? -1)) this.poster.setVisible(false);
  }

  /** Treasure Map: the idol lies under the dirt. Most Wanted: with a bounty on its head, the poster gives it away. */
  private buryIdol(): void {
    const idol = this.field.find((item) => item.mineral_id === IDOL);
    const sprite = idol && this.sprites.get(idol.id);
    if (!sprite || idol.from_deep) return;
    const buried = (this.buried = new BuriedIdol(this, this.effects, sprite, idol));
    if (idol.id !== this.run.bounty_id) return;
    this.time.delayedCall(FIRST_BANNER_MS, () => {
      buried.unearth(true);
      this.combo("bounty_board", "treasure_map", idol.x, idol.y - idol.radius - 130);
    });
  }

  /** Two items do something together: the first time in a run, the game says what that's called. */
  private combo(id: string, partner: string, x: number, y: number): void {
    const name = combosOf(id, this.upgradeDefs.values()).find((combo) => combo.partner === partner)?.name;
    const last = this.registry.get("combosSeen") as { run: string; names: string[] } | undefined;
    const seen = last?.run === this.run.run_id ? last.names : [];
    if (!name || seen.includes(name) || this.ended) return;
    this.registry.set("combosSeen", { run: this.run.run_id, names: [...seen, name] });
    this.show.synergy(name, x, y);
  }

  private bountyPaid(): void {
    this.run.bounty_id = null;
    const poster = this.poster;
    this.poster = null;
    if (!poster) return;
    this.effects.burst(poster.x, poster.y, 0xffe082, 12);
    this.tweens.add({ targets: poster, y: poster.y - 50, scale: 1.8, alpha: 0, duration: 700, ease: "Cubic.out", onComplete: () => poster.destroy() });
  }

  private get crew() {
    const e = this.run.effects;
    const mule = e.mule_loads > 0 ? { left: this.mulesLeft, pulling: this.hook.hauled && this.hook.state === "reeling" } : null;
    return { mule, magpie: e.magpie > 0, mole: e.mole > 0, sapper: e.sapper > 0, golem: e.golem > 0, goose: e.goose_every > 0, pup: e.mimic_rocks > 0, cloud: e.storm_cloud, boneEvery: this.rex && !this.bossWon ? e.fetch_bones : 0, pace: 1 + e.companion_speed, lastJob: this.extra !== null || (this.photo !== null && this.hook.state === "swinging") };
  }

  private nearest(which: (item: HookItem) => boolean, distance: (item: HookItem) => number): HookItem | null {
    return this.field.filter((item) => this.isFree(item) && which(item)).reduce<HookItem | null>((best, item) => (best && distance(best) <= distance(item) ? best : item), null);
  }

  /** What an item counts as now (the backend's _category). */
  private countsAs(item: FieldItem): Mineral["category"] {
    if (item.petrified) return "rock";
    if (item.smelted) return "gold";
    const { category } = this.mineral(item);
    return category === "hazard" ? "creature" : category;
  }

  private isRock(item: HookItem): boolean {
    return this.mineral(item).category === "rock";
  }

  /** What the Mole Sapper digs out next: the most valuable treasure the hook can lift, until it lies close to the winch. Nothing in a boss fight. */
  private buriedTreasure(): HookItem | null {
    if (this.run.boss) return null;
    const most = this.hook.params.maxLiftWeight;
    const far = (item: HookItem) => Math.hypot(item.x - HOOK_ORIGIN.x, item.y - HOOK_ORIGIN.y);
    const deep = (item: HookItem) => !this.wedged.has(item.id) && !item.motion && !item.petrified && item.weight <= most && far(item) > SAPPER_LEAVES && SAPPED.has(this.mineral(item).category);
    return this.nearest(deep, (item) => far(item) / 1e4 - item.value); // the most valuable, and of two alike the nearer
  }

  /** ...and up it goes, straight toward the winch. */
  private sapperHeaves(item: HookItem): void {
    sound.heave();
    this.effects.dust(item.x, item.y + item.radius, 0x8d6e63, 10);
    void this.send(() => this.api.companion(this.run.run_id, "sapper", item.id)).then(({ moved }) => {
      if (!moved) {
        this.wedged.add(item.id);
        return;
      }
      const from = { x: item.x, y: item.y };
      const [x, y] = moved;
      this.lifted(item, { x, y }, "mole_sapper", { delay: 0, duration: 620 });
      this.glides.move(item, { x, y }, { duration: 620, ease: "Back.out", onDone: () => this.effects.sparkle(x, y) });
      for (const k of [0.25, 0.5, 0.75]) this.time.delayedCall(260 * k, () => this.effects.dust(from.x + (x - from.x) * k, from.y + (y - from.y) * k, 0x8d6e63, 6));
    });
  }

  /** The mole (or the magpie) reached a nugget: it's theirs now. */
  private carriedOff(item: HookItem, who: "mole" | "magpie"): Phaser.GameObjects.Image | undefined {
    this.field = this.field.filter((other) => other !== item);
    this.gone.add(item.id);
    const sprite = this.sprites.get(item.id);
    this.sprites.delete(item.id);
    sprite?.setDepth(LIVE_DEPTH + 0.1);
    this.molePay.set(item.id, { sprite, paid: this.send(() => this.api.companion(this.run.run_id, who, item.id)) });
    return sprite;
  }

  /** ...and it's home with it. */
  private moleDelivers(item: HookItem): void {
    const job = this.molePay.get(item.id);
    this.molePay.delete(item.id);
    if (!job) return;
    const { sprite, paid } = job;
    if (sprite) this.tweens.add({ targets: sprite, x: HOOK_ORIGIN.x, y: HOOK_ORIGIN.y, scale: 0, duration: 260, ease: "Quad.in", onComplete: () => sprite.destroy() });
    void paid.then(({ value, money, pot }) => {
      this.potIs(pot);
      this.earn(value, money, HOOK_ORIGIN.x - 70, GROUND_Y - 62);
    });
  }

  /** The little golem came down hard: the rock below falls to pieces, and a nugget is left. */
  private golemStomps(rock: HookItem): void {
    this.field = this.field.filter((item) => item !== rock);
    this.gone.add(rock.id);
    sound.grab("rock");
    const at = this.bossAt;
    const sent = this.send(() => this.api.companion(this.run.run_id, "golem", rock.id, at));
    // The tremor runs down to the rock
    const depth = Math.max(0, rock.y - GROUND_Y);
    for (let d = 40; d < depth; d += 45) this.time.delayedCall(d * 0.5, () => this.effects.dust(rock.x + (Math.random() - 0.5) * 16, GROUND_Y + d, 0x8d6e63, 3));
    this.time.delayedCall(depth * 0.5, () => {
      this.crumble(rock);
      void sent.then(({ spawned }) => this.leaveGold(spawned, rock));
    });
  }

  /** Gold out of a broken rock. Out of a golem's plate it flies off to the ground beside him (returns whether it does). */
  private leaveGold(gold: FieldItem[], rock: HookItem): boolean {
    const flies = this.ring !== null && isPlate(this.run.boss, rock);
    this.spawnItems(gold, flies ? "fly" : "pop", rock);
    return flies;
  }

  /** A rock falls to pieces. */
  private crumble(rock: HookItem): void {
    this.breakApart(rock.id);
    this.effects.chips(rock.x, rock.y, 0x9e9e9e, 10);
    this.effects.dust(rock.x, rock.y, 0x9e9e9e, 14);
  }

  /** Its picture flies apart (so it never just blinks out). */
  private breakApart(id: number, from?: { x: number; y: number }): void {
    const sprite = this.sprites.get(id);
    this.sprites.delete(id);
    if (sprite) this.effects.breakApart(sprite, from);
  }

  /** Demolition Expert: rocks that were blown up pay. */
  private payRubble(paid: number, money: number, at: { x: number; y: number }): void {
    if (paid > 0) this.earn(paid, money, at.x, at.y - 34);
  }

  /** Money that didn't come from the hook. */
  private earn(value: number, money: number, x: number, y: number): void {
    this.banked = Math.max(this.banked, money);
    this.popup(`+$${value}`, "#ffe082", x, y, 24);
    this.effects.coins(x, y + 20, this.hud.coinTarget, Math.min(6, Math.max(2, Math.round(value / 60))), () => {
      sound.coin(value);
      this.run.money = Math.max(this.run.money, money);
      this.coinsLanded();
      this.checkTycoon();
      this.checkTargetReached();
    });
  }

  private coinsLanded(): void {
    if (this.extra && !this.extra.over) this.signs?.pulse();
    else this.hud.pulseMoney();
  }

  // --- Mid-level spawns -----------------------------------------------------------------------

  private goldRainTick(dt: number): void {
    if (this.run.effects.gold_rain <= 0 || this.rains >= GOLD_RAINS_PER_LEVEL) return;
    this.rainClock += dt;
    if (this.rainClock < GOLD_RAIN_EVERY) return;
    this.rainClock -= GOLD_RAIN_EVERY;
    this.rains++;
    void this.send(() => this.api.goldRain(this.run.run_id)).then(({ spawned }) => {
      this.spawnItems(spawned, "fall");
      this.popup(t("Gold rain!"), "#ffe082", HOOK_ORIGIN.x, GROUND_Y + 50, 26);
      this.time.delayedCall(900, () => this.waterTheSoil("gold_rain_totem", 1));
    });
  }

  /** Golden Soil: gold seeps into the nugget nearest the surface, until it's one size larger. With nothing that can grow, it waits. */
  private soilTick(dt: number): void {
    const every = this.run.effects.golden_soil;
    if (!this.soil || every <= 0) return;
    const next = this.nextNugget();
    if (this.soilClock < every) this.soilClock += dt;
    this.soil.update(dt, next, Math.min(1, this.soilClock / every));
    if (!next || this.soilClock < every) return;
    this.soilClock -= every;
    this.growths++;
    void this.send(() => this.api.grow(this.run.run_id, next.id)).then(({ grown }) => grown && this.itGrew(next, grown));
  }

  /** Bumper Crop, Garden Sprinkler: gold rain and coin fountains water the soil, and it's that much further (1 = something grows at once). */
  private waterTheSoil(by: "gold_rain_totem" | "coin_fountain", share: number): void {
    const next = this.soil && !this.ended && !this.photo && !this.extra ? this.nextNugget() : null;
    if (!next) return;
    this.soilClock += share * this.run.effects.golden_soil;
    this.combo("golden_soil", by, next.x, next.y - 70);
  }

  private nextNugget(): HookItem | null {
    return this.growths < GROWTHS_PER_LEVEL ? nextToGrow(this.field, (id) => this.minerals.get(id), "gold_small") : null;
  }

  /** The nugget swells to its new size (on the hook too, if that was quicker). */
  private itGrew(item: HookItem, now: FieldItem): void {
    const before = item.radius;
    Object.assign(item, this.toHookItem({ ...now, x: item.x, y: item.y }));
    const sprite = this.sprites.get(item.id);
    if (!sprite) return;
    sprite.setTexture(mineralTexture(this, this.mineral(item), item.id));
    this.tweens.add({ targets: sprite, scale: { from: before / item.radius / ART_SCALE, to: 1 / ART_SCALE }, duration: 620, ease: "Back.out" });
    this.soil?.grown(item, item.radius);
    sound.grow();
    this.popup(`$${item.value}`, "#ffe082", item.x, item.y - item.radius - 16, 24);
  }

  /** Put new items on the field: they pop in, fly out from the winch, or fall from the sky. */
  private spawnItems(items: FieldItem[], style: "pop" | "fly" | "fall", from = { x: HOOK_ORIGIN.x, y: HOOK_ORIGIN.y }): void {
    if (this.photo && style !== "pop") return; // nothing falls into a photograph
    if (items.length > 0 && style !== "pop") sound.sparkle();
    for (const spawned of items) {
      const item = this.toHookItem(spawned);
      if (item.behind != null) this.gus?.belt.add(item, this.field);
      this.field.push(item);
      const sprite = this.makeSprite(item);
      if (this.photo) sprite.setDepth(LIVE_DEPTH - 0.05); // it wasn't there when the picture was taken
      this.sprites.set(item.id, sprite);
      const { scale } = sprite;
      if (style === "pop") {
        sprite.setScale(0);
        this.tweens.add({ targets: sprite, scale, duration: 300, ease: "Back.out" });
        this.effects.sparkle(item.x, item.y);
      } else if (style === "fly") {
        sprite.setPosition(from.x, from.y);
        this.tweens.add({ targets: sprite, x: item.x, y: item.y, duration: FLIGHT_MS, ease: "Quad.out" });
      } else {
        sprite.setPosition(item.x, GROUND_Y - 80 - Math.random() * 60);
        this.tweens.add({ targets: sprite, y: item.y, duration: 700 + Math.random() * 300, ease: "Bounce.out" });
      }
    }
  }

  // --- Boss levels ------------------------------------------------------------------------------

  private isHeart(item: FieldItem): boolean {
    return this.run.boss !== null && item.mineral_id === this.run.boss.heart;
  }

  /** Plates not yet brought back or destroyed (carried ones still count, as they do for the backend). */
  private platesLeft(counts: (item: FieldItem) => boolean): number {
    return this.field.filter(counts).length + this.hook.carried.filter((i) => counts(i) && !this.gone.has(i.id)).length;
  }

  /**
   * Keep the heart in step with the plates: while it's covered it can't be lifted (the hook bounces
   * off with "Armored!"), and once few enough of the plates that count are left the boss staggers.
   */
  private updateBoss(): void {
    const boss = this.run.boss;
    if (!boss || this.bossWon) return;
    this.guardsLeft = this.goblin ? this.goblin.heist.state.sack.length : this.platesLeft((i) => guardsHeart(boss, i)) + this.mending + this.meals;
    const left = boss.snake || boss.fossil || boss.belt || this.goblin ? this.guardsLeft : this.platesLeft((i) => isPlate(boss, i));
    if (this.platesSeen >= 0 && left < this.platesSeen) this.bossBody?.hurt();
    this.platesSeen = left;
    const open = boss.fossil ? this.rex!.changed !== null : this.guardsLeft <= boss.expose_at;
    const heart = this.field.find((i) => this.isHeart(i));
    if (heart) heart.weight = open ? this.mineral(heart).weight : 999;
    if (open === this.heartOpen && this.heartPulse !== null) return;
    const first = this.heartPulse === null;
    this.heartOpen = open;
    this.bossBody?.setStaggered(open);
    const sprite = heart ? this.sprites.get(heart.id) : undefined;
    this.heartPulse?.stop();
    if (this.rex) this.heartPulse = this.tweens.add({ targets: {}, duration: 1 }); // he shows it himself
    else if (sprite) {
      sprite.setScale(1 / ART_SCALE);
      if (open) {
        sprite.clearTint();
        this.heartPulse = this.tweens.add({ targets: sprite, scale: 1.15 / ART_SCALE, duration: 420, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      } else {
        if (this.golem) sprite.setTint(0x8a6a3a);
        this.heartPulse = this.tweens.add({ targets: sprite, alpha: 1, duration: 1 });
      }
    }
    if (!first && open && heart) {
      const kind = this.rex?.changed;
      this.popup(kind ? formWords(kind).exposed : bossWords(boss).exposed, "#ffd54f", heart.x, heart.y - (kind === "frog" ? 440 : kind ? 170 : 70), 30); // (a frog jumps right away)
      for (let i = 0; i < 6; i++) this.effects.sparkle(heart.x + (Math.random() - 0.5) * 60, heart.y + (Math.random() - 0.5) * 60);
      sound.fanfare([67, 71, 74]);
    }
  }

  /** Every few seconds the boss attacks: hurls rocks, regrows plates, slams loose some gold (golem), dashes (snake), goes stealing (goblin) or roars (King Rex). */
  private bossTick(dt: number): void {
    const boss = this.run.boss;
    if (!boss || this.bossWon) return;
    if (this.goblin && (this.goblin.heist.phase !== "hidden" || this.goblin.heist.waiting)) return;
    if (this.rex?.dazed || this.rex?.lost || this.rex?.inPieces || this.snake?.slither.confused || ((this.golem || this.gus) && this.tremor.dizzy)) return;
    this.bossClock += dt * this.clockRate;
    if (this.bossClock < boss.action_every) return;
    this.bossClock -= boss.action_every;
    const at = this.bossAt;
    if (this.gus && this.heartOpen) return; // he can barely sit up
    if (this.goblin) this.goblin.heist.waiting = true;
    void this.send(() => this.api.bossAction(this.run.run_id, at)).then((res) => {
      if (this.bossWon || this.ended || this.photo) return;
      if (res.action === "heist") {
        this.goblin?.heist.begin(res.burglar!);
        const coins = res.spawned.filter((item) => item.mineral_id === BAIT);
        const barrels = res.spawned.filter((item) => item.mineral_id !== BAIT);
        this.spawnItems(barrels, "fall");
        for (const barrel of barrels) this.popup(t("TNT!"), "#ffcc80", barrel.x, barrel.y - 44, 24);
        if (coins.length > 0) {
          this.spawnItems(coins, "fly");
          this.miner.jolt();
          sound.coin(100);
        }
        sound.cackle();
        return;
      }
      if (res.action === "stomp" || res.action === "sweep" || res.action === "bite" || res.action === "pinch") return this.rexAttacks(res.action, res.spawned);
      const { x, y } = this.snake?.slither.at(0) ?? this.rex?.skull ?? boss;
      const above = y - (this.golem ? bossRadius(boss) : 0) - 50;
      if (res.action === "throw") {
        const hand = this.bossBody?.throwRock() ?? { x, y };
        if (this.gus) sound.cough();
        else sound.throwHook();
        this.time.delayedCall(260, () => {
          this.spawnItems(res.spawned, "fly", hand);
          this.time.delayedCall(560, () => res.spawned.forEach((r) => this.effects.dust(r.x, r.y, 0x9e9e9e, 8)));
        });
      } else if (res.action === "slam") {
        this.golem?.slam((fists) => {
          fists.forEach((f) => this.effects.dust(f.x, f.y, 0x8d6e63, 18));
          this.effects.shake(180, 0.003);
          sound.explosion();
          this.spawnItems(res.spawned, "pop");
          this.popup(t("Gold shaken loose!"), "#ffe082", boss.x, boss.y + bossRadius(boss) + 60, 22);
        });
      } else if (res.action === "regrow") {
        this.bossBody?.regrow();
        this.spawnItems(res.spawned, "pop");
        this.popup(bossWords(boss).regrow, "#ff8a80", x, above, 24);
        sound.shatter();
      } else if (res.action === "barrels") {
        this.spawnItems(res.spawned, "fall");
        for (const barrel of res.spawned) this.popup(t("TNT!"), "#ffcc80", barrel.x, barrel.y - 44, 24);
      } else if (res.action === "rocks") {
        this.spawnItems(res.spawned, "fall");
        for (const rock of res.spawned) this.popup(t("Food! Take it first!"), "#c5e1a5", rock.x, rock.y - 60, 22);
      } else if (res.action === "dash") {
        // The hiss comes first, so there's a moment to react
        sound.hiss();
        this.popup(t("Hsss!"), "#c5e1a5", x, above, 28);
        this.time.delayedCall(DASH_WARNING_MS, () => this.snake?.slither.dash());
      } else if (res.action === "pinned") {
        sound.hiss();
        this.popup(t("Hsss!"), "#c5e1a5", x, above, 28);
        this.stampOnTail();
      } else if (res.action === "lever") {
        this.gus?.him.pullLever(() => {
          if (this.heartOpen || this.bossWon) return;
          this.gus?.belt.hurry();
          sound.lever();
          this.popup(t("Faster!"), "#ffcc80", x, y - 300, 28);
        });
      } else if (res.action === "helpless") {
        this.golem?.struggle();
        this.popup(t("His arm won't move!"), "#ffe082", x, above, 26);
        sound.creak(0.5);
      }
      this.golem?.setArms(res.arms_out);
    });
  }

  /** Snake Boots: it hisses, and before it can do anything there's a boot on its tail. */
  private stampOnTail(): void {
    if (!this.snake) return;
    this.miner.hurl(this.snake.tail.x < this.miner.hand.x);
    this.snake.stampOn(this.run.effects.pin_tail, () => this.miner.hand, {
      thrown: () => sound.throwHook(),
      landed: (x, y) => {
        sound.stomp();
        this.effects.chips(x, y, 0x8d6e63, 16);
        this.effects.shake(130, 0.0028);
        this.popup(t("STOMP!"), "#ffe082", x, y - 190, 40);
      },
      ouch: () => sound.squeal(),
      tugged: (x, y) => {
        this.effects.dust(x, y, 0xb08a62, 6);
        sound.creak(0.22);
      },
      loose: (x, y) => {
        this.effects.dust(x, y, 0xb08a62, 14);
        sound.pop();
      },
    });
  }

  /** The hook has its heart: the boss is beaten. The clock stops, the boss falls apart, and the heart comes straight home. */
  private bossDefeated(): void {
    const boss = this.run.boss;
    if (!boss || this.bossWon) return;
    this.bossWon = true;
    this.tracker.bossBeaten(boss.id, this.timeLeft, this.matches.length > 0);
    this.tracker.flush();
    this.remember();
    this.hook.comeHome();
    this.hook.hauled = true; // it comes up as if it weighed nothing
    this.tearing = this.ropeHeld = 0;
    sound.setIntensity(0);
    sound.fanfare([67, 71, 74, 79]);
    this.effects.flare(this.hook.tipX, this.hook.tipY, 220, 0xffe082, 420);
    this.bossFalls(boss);
  }

  /** The page was closed after the boss was beaten: it falls apart once more, and a heart that wasn't home yet comes up now. */
  private finishVictory(boss: BossState): void {
    this.bossWon = true;
    const heart = this.field.find((item) => this.isHeart(item));
    if (heart) {
      this.field = this.field.filter((item) => item !== heart);
      this.collect([heart], this.flyUp(heart, 300, true));
    }
    this.bossFalls(boss);
  }

  private bossFalls(boss: BossState): void {
    this.heartPulse?.stop();
    for (const item of [...this.hook.carried, ...this.airborne]) if (this.isHeart(item)) this.sprites.get(item.id)?.setScale(1 / ART_SCALE);
    // Any plates still on it crumble with it (the level is about to end anyway).
    const loose = this.field.filter((i) => isPlate(boss, i) || (boss.fossil && i.bone != null));
    if (this.rex) this.collapse(loose);
    else loose.forEach((plate, i) =>
      this.time.delayedCall(150 + i * 80, () => {
        this.effects.dust(plate.x, plate.y, 0x8d6e63, 10);
        this.removeSprite(plate.id);
      }),
    );
    loose.forEach((plate) => this.gone.add(plate.id));
    this.field = this.field.filter((i) => !loose.includes(i));
    this.bossBody?.crumble((x, y) => {
      this.effects.dust(x, y, 0x8d6e63, 20);
      sound.grab("rock");
    });
    this.time.delayedCall(700, () => {
      sound.levelPassed();
      this.cameras.main.flash(250, 255, 224, 130);
      const box = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT * 0.38).setDepth(40).setScale(0.6 * UI_SCALE).setAlpha(0);
      box.add(panel(this, -340, -70, 680, 140, 0.85));
      box.add(this.add.text(0, -32, t("BOSS DEFEATED"), textStyle(22, "#ffe0b2", { fontStyle: "bold", letterSpacing: 8 })).setOrigin(0.5));
      box.add(this.add.text(0, 14, boss.name, textStyle(48, "#ffd54f", { fontStyle: "bold" })).setOrigin(0.5));
      this.tweens.add({ targets: box, scale: UI_SCALE, alpha: 1, duration: 260, ease: "Back.out" });
    });
  }

  /** King Rex without his skull: everything he was made of drops to the ground, bone by bone. */
  private collapse(bones: HookItem[]): void {
    const ground = this.run.boss!.fossil!.hip_y + 225;
    bones.forEach((bone, i) => {
      const sprite = this.sprites.get(bone.id);
      this.sprites.delete(bone.id);
      if (!sprite) return;
      const side = Math.random() < 0.5 ? -1 : 1;
      const delay = i * 55;
      this.tweens.add({ targets: sprite, y: ground - Math.random() * 26, duration: 620, delay, ease: "Bounce.out" });
      this.tweens.add({ targets: sprite, x: bone.x + side * (20 + Math.random() * 90), rotation: sprite.rotation + side * (0.6 + Math.random() * 1.6), duration: 620, delay, ease: "Quad.out" });
      this.tweens.add({ targets: sprite, alpha: 0, duration: 700, delay: 1500 + delay, onComplete: () => sprite.destroy() });
      this.time.delayedCall(delay + 230, () => this.effects.dust(sprite.x, ground + 8, 0xb58c58, 6));
    });
    sound.bones(12);
  }

  // --- Transformations ------------------------------------------------------------------------

  private transformationBadges(): { id: string; name: string; description: string }[] {
    return this.run.transformations.map((id) => ({ id, name: this.transformationDefs.get(id)?.name ?? id, description: this.transformationDefs.get(id)?.description ?? "" }));
  }

  /** The level number, its theme and a line about it, fading out over the first seconds. */
  private introduceLevel(): void {
    this.time.delayedCall(250, () => sound.levelStart());
    const box = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT * (this.run.boss?.belt ? 0.29 : 0.42)).setDepth(38).setScale(UI_SCALE).setAlpha(0); // clear of the belt
    const level = t("Level {n}", { n: this.run.level });
    const label = this.run.boss ? `${level}  ·  ${t("BOSS")}` : level;
    box.add(this.add.text(0, -34, label, textStyle(26, this.run.boss ? "#ff8a80" : "#ffe0b2", { fontStyle: "bold", letterSpacing: 4 })).setOrigin(0.5));
    if (this.run.archetype_name) {
      box.add(this.add.text(0, 6, this.run.archetype_name, textStyle(48, "#ffd54f", { fontStyle: "bold" })).setOrigin(0.5));
      box.add(this.add.text(0, 50, this.run.archetype_blurb, textStyle(20, "#f3e5c0")).setOrigin(0.5));
    }
    const { matches } = this;
    if (matches.length > 0) box.add(this.add.text(0, 86, t("You came prepared:  {items}", { items: matches.map((item) => item.name).join("  +  ") }), textStyle(22, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5));
    matches.forEach(({ id }, i) =>
      this.time.delayedCall(700 + i * 350, () => {
        this.hud.hop(id);
        if (this.active?.id === id) this.activeButton?.nudge(true);
        sound.sparkle();
      }),
    );
    this.tweens.add({ targets: box, alpha: 1, duration: 300 });
    this.tweens.add({ targets: box, alpha: 0, y: box.y - 30, delay: this.run.boss ? 3000 : 1900, duration: 600, onComplete: () => box.destroy() });
  }

  /** A transformation kicks in. */
  private banner(id: string): void {
    const t = this.transformationDefs.get(id);
    this.show.transformation(id, t?.name ?? id, t?.description ?? "", this.hud.formSpot(id), () => this.hud.hop(id));
  }

  /** What was picked or completed since the last level: its icon hops, and a transformation gets its moment. */
  private welcomeNewItems(): void {
    takeNewUpgrades(this).forEach((picked, i) => this.time.delayedCall(700 + i * 260, () => {
      this.hud.hop(picked);
      if (this.active?.id === picked) this.activeButton?.nudge(true);
    }));
    const known = this.registry.get("formsSeen") as { run: string; ids: string[] } | undefined;
    const { run_id, transformations } = this.run;
    const fresh = known?.run === run_id ? transformations.filter((id) => !known.ids.includes(id)) : [];
    this.registry.set("formsSeen", { run: run_id, ids: [...transformations] });
    fresh.forEach((id, i) => this.time.delayedCall(FIRST_BANNER_MS + i * 2800, () => this.banner(id)));
  }

  private detonate(barrel: HookItem): void {
    // Only the barrel leaves the hook; anything else carried stays (unless the blast destroys it).
    this.hook.drop([barrel]);
    this.struck = true;
    this.removeSprite(barrel.id);
    const radius = (this.mineral(barrel).explosion_radius ?? 0) * (1 + this.run.effects.blast_mult);
    this.effects.explosion(barrel.x, barrel.y, radius);
    this.tracker.add("barrels");
    const at = this.bossAt;
    const over = this.blast(barrel, radius);
    void this.send(() => this.api.explode(this.run.run_id, barrel.id, at)).then(({ destroyed_ids, spawned, burglar, paid, money }) => {
      const rest = this.spillLoot(this.bonesFall(destroyed_ids, spawned), burglar);
      this.removeDestroyed(destroyed_ids, barrel);
      over(destroyed_ids);
      this.payRubble(paid, money, barrel);
      this.tracker.best("blast_rocks", destroyed_ids.length);
      this.spawnItems(rest, "fly", barrel);
    });
  }

  /** A powder keg goes off as the hook flies through it. The rocks it takes with it are gone right away (the backend says the same): the hook would run into them before the answer is here. */
  private flyThrough(keg: HookItem): void {
    const blast = (this.mineral(keg).explosion_radius ?? 0) * (1 + this.run.effects.blast_mult);
    const rubble = this.field.filter((item) => this.isRock(item) && !isOn(item) && Math.hypot(item.x - keg.x, item.y - keg.y) <= blast + item.radius);
    this.field = this.field.filter((item) => item !== keg && !rubble.includes(item));
    for (const rock of rubble) {
      this.gone.add(rock.id);
      this.crumble(rock);
    }
    this.detonate(keg);
  }

  /** Special Delivery: the miner hurls the kegs one after another; they spin through the air, thump down and lie there with their fuses lit. */
  private tossKegs(kegs: FieldItem[]): void {
    if (kegs.length === 0) return;
    this.miner.hurl(kegs[0].x < this.miner.hand.x);
    const { x: fromX, y: fromY } = this.miner.hand;
    kegs.forEach((spawned, i) => {
      const item = this.toHookItem(spawned);
      const sprite = this.makeSprite(item).setPosition(fromX, fromY).setDepth(HOOK_DEPTH + 0.6).setVisible(false);
      this.sprites.set(item.id, sprite);
      const { x, y } = item;
      const high = 90 + Math.random() * 40;
      const spin = (x < fromX ? -1 : 1) * Math.PI * 4;
      this.tweens.addCounter({
        from: 0,
        to: 1,
        delay: 210 + i * 170,
        duration: 420 + Math.hypot(x - fromX, y - fromY) * 0.35,
        ease: "Sine.in",
        onStart: () => {
          sprite.setVisible(true);
          sound.throwHook();
        },
        onUpdate: (tween) => {
          const k = tween.getValue() ?? 1;
          sprite.setPosition(fromX + (x - fromX) * k, fromY + (y - fromY) * k - 4 * high * k * (1 - k)).setRotation(spin * (1 - k));
        },
        onComplete: () => {
          if (this.ended || this.gone.has(item.id)) return;
          this.field.push(item);
          sprite.setPosition(x, y).setRotation(0).setDepth(ITEM_DEPTH);
          this.tweens.add({ targets: sprite, scaleX: { from: sprite.scaleX * 1.3, to: sprite.scaleX }, scaleY: { from: sprite.scaleY * 0.7, to: sprite.scaleY }, duration: 260, ease: "Back.out" });
          this.effects.dust(x, y + item.radius, 0x8d6e63, 12);
          sound.thud();
        },
      });
    });
  }

  /** Their fuses burn down slowly: sparks fly off them. */
  private burnFuses(dt: number): void {
    for (const item of this.field) {
      if (item.mineral_id === KEG && Math.random() < dt * 7) this.effects.fuse(item.x + item.radius * 0.5, item.y - item.radius * 1.15);
    }
  }

  /** Seismograph: the wave is on its way. A boss it runs into can't find its feet for a while. */
  private shakeGround(seconds: number): void {
    sound.quake();
    this.miner.flinch();
    this.tremor.start();
    if (!this.run.boss || this.bossWon) return;
    this.tremor.daze(seconds);
    this.snake?.slither.daze(seconds);
    this.goblin?.heist.daze(seconds);
    this.rex?.daze(seconds);
    this.gus?.belt.daze(seconds);
    this.golem?.struggle();
  }

  /** ...and everything it reaches goes to its new place. */
  private settle(moved: Record<string, [number, number]>): void {
    for (const [id, [x, y]] of Object.entries(moved)) {
      const item = this.field.find((other) => other.id === Number(id));
      if (item) this.lifted(item, { x, y }, "seismograph", this.tremor.move(item, { x, y }, this.glides));
    }
  }

  /** Where a dizzy boss gets its stars (the snake and King Rex have their own way to show it), and whether it's out of sight. */
  private dizzyHead(): { head: { x: number; y: number; reach: number } | null; hidden: boolean } {
    const boss = this.run.boss;
    if (this.goblin) {
      const { heist } = this.goblin;
      const { x, y } = heist.position;
      return { head: heist.hidden ? null : { x, y: y - 40, reach: 24 }, hidden: heist.hidden };
    }
    if (this.gus) return { head: { ...this.gus.him.brow, reach: 74 }, hidden: false };
    return { head: this.golem && boss ? { x: boss.x, y: boss.y - 225, reach: 54 } : null, hidden: false };
  }

  /** Midas Claw: a grabbed rock turns to gold (the backend pays it like gold). */
  private goldify(rock: HookItem): void {
    const sprite = this.sprites.get(rock.id);
    sprite?.setTexture(mineralTexture(this, this.mineral(rock), rock.id, "gold"));
    for (let i = 0; i < 4; i++) this.effects.sparkle(rock.x + (Math.random() - 0.5) * rock.radius, rock.y + (Math.random() - 0.5) * rock.radius);
  }

  /** Bore Drill: the rock crumbles and the hook keeps going. Phoenix: it melts. */
  private shred(rock: HookItem): void {
    this.field = this.field.filter((item) => item !== rock);
    const burns = this.run.effects.melt_rocks > 0;
    if (burns) this.melt(rock);
    else {
      this.removeSprite(rock.id);
      this.effects.dust(rock.x, rock.y, parseInt(this.mineral(rock).color.slice(1), 16), 16);
      this.effects.chips(rock.x, rock.y, 0x9e9e9e, 6);
    }
    const at = this.bossAt;
    void this.send(() => this.api.drill(this.run.run_id, rock.id, at)).then(({ spawned }) => {
      const flies = this.leaveGold(spawned, rock);
      if (burns && this.hook.state !== "swinging") spawned.forEach((gold) => this.glow(gold, flies ? FLIGHT_MS : 0));
    });
  }

  /** The firebird goes through a rock: it turns white-hot, runs, and is gone in a burst of embers. */
  private melt(rock: HookItem): void {
    const { x, y, radius } = rock;
    const sprite = this.sprites.get(rock.id);
    this.sprites.delete(rock.id);
    if (sprite) {
      const { scale } = sprite;
      this.tweens.killTweensOf(sprite);
      sprite.setTintFill(0xffe9b0).setDepth(ITEM_DEPTH + 0.5);
      const glow = this.add.image(x, y, "fx:glow").setBlendMode("ADD").setTint(0xff7a1e).setDepth(ITEM_DEPTH + 0.4).setScale((radius / 32) * 2.4).setAlpha(0.85);
      this.tweens.add({ targets: sprite, scaleX: scale * 1.35, scaleY: scale * 0.22, y: y + radius * 0.7, duration: 620, delay: 90, ease: "Quad.in", onComplete: () => sprite.destroy() });
      this.tweens.add({ targets: sprite, alpha: 0, delay: 430, duration: 280 });
      this.tweens.addCounter({ from: 0, to: 1, duration: 480, onUpdate: (c) => sprite.active && sprite.setTintFill(moltenColor(c.getValue() ?? 1)) });
      this.tweens.add({ targets: glow, alpha: 0, y: y + radius * 0.4, duration: 900, ease: "Quad.in", onComplete: () => glow.destroy() });
    }
    this.effects.flare(x, y, radius * 2.6, 0xff8a2e, 300, 0.8);
    this.effects.ring(x, y, radius * 0.6, radius * 2.3, 0xffa040, 420);
    this.effects.embers(x, y, radius);
    if (radius > 25) this.time.delayedCall(170, () => this.effects.embers(x, y + radius * 0.3, radius * 0.6)); // big ones burn a little longer
    sound.melt(radius);
  }

  /** Gold that has just run out of a rock is too hot to take: it glows until the hook is home. */
  private glow(gold: FieldItem, delay = 0): void {
    const light = this.add.image(gold.x, gold.y, "fx:glow").setDepth(ITEM_DEPTH + 0.6).setBlendMode("ADD").setTint(0xff9a35).setScale((gold.radius / 32) * 2.1).setAlpha(delay > 0 ? 0 : 0.95);
    this.tweens.add({ targets: light, alpha: { from: 0.95, to: 0.6 }, delay, duration: 190, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.hot.set(gold.id, light);
  }

  /** The hook is home, and the gold has cooled. */
  private coolDown(): void {
    for (const [id, light] of this.hot) {
      this.tweens.killTweensOf(light);
      this.tweens.add({ targets: light, alpha: 0, duration: 420, onComplete: () => light.destroy() });
      if (this.sprites.has(id)) this.effects.sparkle(light.x + light.displayWidth * 0.1, light.y - light.displayHeight * 0.1);
    }
    this.hot.clear();
  }

  /** Remove destroyed items from the field, and from the hook if they were being carried. Rocks break into pieces that fly away from the blast at `from`. */
  private removeDestroyed(ids: number[], from: { x: number; y: number }): void {
    for (const id of ids) {
      const item = this.field.find((i) => i.id === id) ?? this.hook.carried.find((i) => i.id === id);
      if (item && this.mineral(item).category === "rock") this.breakApart(id, from);
      else if (item) this.effects.dust(item.x, item.y, 0x8d6e63, 10);
    }
    ids.forEach((id) => this.gone.add(id));
    this.field = this.field.filter((item) => !ids.includes(item.id));
    this.hook.drop(this.hook.carried.filter((item) => ids.includes(item.id)));
    ids.forEach((id) => this.removeSprite(id));
  }

  // --- The active enhancement --------------------------------------------------

  /** Whether it can be used right now, and how many uses are left. */
  private get readiness(): { charges: number; usable: boolean } {
    const { active } = this;
    const charges = (active && this.run.active_charges[active.id]) ?? 0;
    return { charges, usable: charges > 0 && !!active?.action && canUseActive(active.action, this.hook.state, this.hook.carried.length, this.carriedRocks().length, this.photo !== null, this.primed, this.extra !== null) };
  }

  private useActive(): void {
    const { active } = this;
    const { charges, usable } = this.readiness;
    if (!active || !usable || this.ended || this.drawing || this.bossWon) return;
    const target = active.action === "smash_rock" ? this.pickaxeTarget() : null;
    if (active.action === "smash_rock" && !target) {
      this.popup(t("No rock that way"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 24);
      return;
    }
    const bolt = active.action === "thunderbolt" ? this.boltAhead() : null;
    if (bolt && bolt.rocks.length === 0 && !bolt.treasure) {
      this.popup(t("Nothing to strike that way"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 24);
      return;
    }
    if (active.action === "deliver_tnt" && !this.run.boss && !this.field.some((item) => this.isRock(item))) {
      this.popup(t("No rock left to blow up"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 24);
      return;
    }
    const lots = active.action === "random_pull" ? this.withinReach.filter((item) => !this.isHeart(item)) : [];
    if (active.action === "random_pull" && lots.length === 0) {
      this.popup(t("Nothing left in the ground"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 24);
      return;
    }
    if (active.action === "destroy_carried" && this.hook.carried.some((item) => this.isHeart(item))) {
      this.popup(t("Not that one: reel it in!"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 26);
      return;
    }
    this.run.active_charges[active.id] = charges - 1;
    sound.power();

    const body: Parameters<GameApi["useActive"]>[1] = { enhancement_id: active.id };
    const p = active.params;
    let landed: Promise<void> = Promise.resolve();
    const next = bolt?.treasure ? this.leap(bolt.treasure) : null;
    const caught = [bolt?.treasure ?? [], next ?? []].flat();
    let home: Promise<void> | undefined;
    let over: ReturnType<GameScene["blast"]> | undefined;
    switch (active.action) {
      case "destroy_carried": {
        const items = this.hook.dropAll();
        this.struck = true;
        body.item_ids = items.map((item) => item.id);
        this.effects.explosion(this.hook.tipX, this.hook.tipY, 45);
        items.forEach((item) => this.removeSprite(item.id));
        break;
      }
      case "add_time":
        this.addTime(p.seconds, t("+{n}s", { n: p.seconds }), "#80d8ff", (UI_WIDTH - 180) * UI_SCALE, 150 * UI_SCALE, 32);
        break;
      case "boost_reel":
        this.turboMult = p.mult;
        this.reelBoostLeft = p.seconds;
        this.popup(t("Turbo!"), "#80d8ff", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        break;
      case "slow_swing":
        this.primed = true;
        body.boss_at = this.bossAt;
        this.gus?.belt.ask(inRow(this.field).slice(0, p.fling)); // those are about to fly off
        sound.brake();
        for (let i = 0; i < 9; i++) this.time.delayedCall(i * 40, () => this.effects.chips(HOOK_ORIGIN.x + (i % 2 ? 14 : -14), HOOK_ORIGIN.y - 8, 0xffd27a, 2));
        this.popup(t("Handbrake!"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        break;
      case "harpoon":
        this.primed = true;
        this.loadHarpoon();
        break;
      case "value_boost":
        this.popup(t("Gold Rush! Next {n} items x{mult}", { n: p.items, mult: p.mult }), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        break;
      case "explode_at_hook":
        this.struck = true;
        body.x = this.hook.tipX;
        body.y = this.hook.tipY;
        body.boss_at = this.bossAt;
        this.effects.explosion(body.x, body.y, p.radius * (1 + this.run.effects.blast_mult));
        over = this.blast({ x: body.x, y: body.y }, p.radius * (1 + this.run.effects.blast_mult));
        break;
      case "smelt_carried":
        body.item_ids = this.carriedRocks().map((item) => item.id);
        break;
      case "smash_rock":
        body.boss_at = this.bossAt;
        if ("arm" in target!) {
          body.arm = target.arm;
          this.golem!.out[ARMS.indexOf(target.arm)] = p.disarm;
        } else body.item_ids = [target!.id];
        landed = this.throwPickaxe(target!);
        break;
      case "thunderbolt":
        body.item_ids = [...bolt!.rocks, ...caught].map((item) => item.id);
        ({ hit: landed, home } = this.throwBolt(bolt!, caught));
        this.tracker.add("lightning_pulls", caught.length);
        break;
      case "deliver_tnt":
        body.boss_at = this.bossAt;
        this.popup(t("Special delivery!"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        break;
      case "quake":
        body.boss_at = this.bossAt;
        this.shakeGround(p.boss_seconds);
        this.popup(t("Earthquake!"), "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        break;
      case "random_pull":
        this.drawing = true; // everything stays where it is until the light has stopped
        body.item_ids = lots.map((item) => item.id);
        body.boss_at = this.bossAt;
        this.popup(t("What will it be?"), "#ffe082", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        this.updateHud();
        break;
    }

    void this.send(() => this.api.useActive(this.run.run_id, body)).then((res) => {
      this.potIs(res.pot);
      this.run.active_charges[active.id] = res.charges_left;
      this.run.gold_rush_items = res.gold_rush_items;
      this.run.gold_rush_mult = res.params.mult ?? this.run.gold_rush_mult;
      for (const [id, value] of Object.entries(res.revalued)) this.smelt(Number(id), value);
      if (res.action === "smash_rock") {
        void landed.then(() => {
          this.payRubble(res.paid, res.money, target!);
          if (!("arm" in target!)) this.leaveGold(res.spawned, target!);
        });
        return;
      }
      if (res.action === "slow_swing") return this.flingPieces(res.destroyed_ids);
      if (res.action === "deliver_tnt") return this.tossKegs(res.spawned);
      if (res.action === "quake") return this.settle(res.moved);
      if (res.action === "random_pull") return void this.drawLot(lots, lots.find((item) => item.id === res.picked)!);
      if (bolt) {
        void landed.then(() => this.payRubble(res.paid, res.money, bolt.end));
        return;
      }
      this.payRubble(res.paid, res.money, { x: body.x ?? HOOK_ORIGIN.x, y: body.y ?? HOOK_ORIGIN.y });
      if (res.destroyed_ids.length > 0) this.removeDestroyed(res.destroyed_ids, { x: body.x ?? HOOK_ORIGIN.x, y: body.y ?? HOOK_ORIGIN.y });
      over?.(res.destroyed_ids);
      if (res.action === "explode_at_hook") this.tracker.best("blast_rocks", res.destroyed_ids.length);
      const spawned = this.spillLoot(res.spawned, res.burglar);
      if (spawned.length > 0) this.spawnItems(spawned, "fly", { x: body.x ?? HOOK_ORIGIN.x, y: body.y ?? HOOK_ORIGIN.y });
    });
    if (caught.length > 0) this.collect(caught, home);
  }

  /** Lucky Dip: the light finds the winner, and up it comes. TNT goes off where it lies, a crystal shatters, and a snake nobody can sell is thrown away. */
  private async drawLot(lots: readonly HookItem[], won: HookItem): Promise<void> {
    this.dip ??= new LuckyDraw(this, this.effects, { width: GAME_WIDTH, top: GROUND_Y, height: GAME_HEIGHT }, DRAW_DEPTH);
    const lot = (item: HookItem) => ({ sprite: this.sprites.get(item.id)!, radius: item.radius });
    const others = lots.filter((item) => item !== won && item !== this.buried?.idol && this.sprites.get(item.id)?.visible); // (the light doesn't give away what's buried)
    const winner = lot(won);
    const { category } = this.mineral(won);
    const snake = category === "hazard" && !this.run.effects.charm_snakes;
    await this.dip.run([winner, ...others.map(lot)], winner, !snake && this.countsAs(won) !== "rock" && category !== "explosive");
    this.drawing = false;
    this.field = this.field.filter((item) => item !== won);
    if (category === "explosive") return this.detonate(won);
    if (category === "crystal") return this.shatterCrystal(won);
    this.takeOff(won);
    this.effects.dust(won.x, won.y, 0xc8a27a, 12);
    this.miner.jolt();
    sound.grab(this.countsAs(won) === "rock" ? "rock" : won.motion ? "creature" : "treasure");
    const flight = this.flyUp(won, 0, true);
    if (!snake) return this.collect([won], flight);
    this.gone.add(won.id);
    await flight;
    this.tossAway(won.id);
  }

  /** The miner takes one look at it, and over the shoulder it goes. */
  private tossAway(id: number): void {
    const sprite = this.sprites.get(id);
    if (!sprite) return;
    sound.hiss();
    this.miner.flinch();
    this.popup(t("Not you!"), "#ff8a80", HOOK_ORIGIN.x, GROUND_Y - 55, 28);
    this.tweens.add({ targets: sprite, x: "+=520", angle: "+=900", duration: 760 });
    this.tweens.add({ targets: sprite, y: { from: sprite.y, to: -60 }, duration: 760, ease: "Quad.out", onComplete: () => this.removeSprite(id) });
  }

  /** Rocks on the hook that the Smelter could turn into gold. */
  private carriedRocks(): HookItem[] {
    return this.hook.carried.filter((item) => this.countsAs(item) === "rock");
  }

  /** Smelter: a carried rock glows white-hot and turns to gold. */
  private smelt(id: number, value: number): void {
    const item = this.hook.carried.find((other) => other.id === id);
    if (!item) return;
    item.value = value;
    item.smelted = true;
    item.petrified = false;
    this.effects.flare(item.x, item.y, item.radius * 3, 0xffb347, 420);
    this.goldify(item);
    this.popup(t("Smelted!  ${n}", { n: value }), "#ffd54f", item.x, item.y - item.radius - 24, 24);
    sound.sparkle();
  }

  /** What a pickaxe thrown right now would hit first: a rock, or an arm of the golem boss (it sticks in the shoulder). */
  private pickaxeTarget(): HookItem | { x: number; y: number; radius: number; arm: Arm } | null {
    const rocks = (this.gus ? this.withinReach : this.field).filter((i) => this.mineral(i).category === "rock");
    const arms = this.golem && !this.bossWon ? golemArms(this.run.boss!, this.golem.out) : [];
    const hit = firstRockInLine(HOOK_ORIGIN.x, HOOK_ORIGIN.y, this.hook.angle, [...rocks, ...arms]);
    return hit && "arm" in hit ? arms.find((stone) => stone.arm === hit.arm)! : hit;
  }

  /** The pickaxe spins off to `rock` and smashes it, or sticks in the golem's shoulder. Resolves when it hits. */
  private throwPickaxe(rock: HookItem | { x: number; y: number; arm: Arm }): Promise<void> {
    if (!("arm" in rock)) {
      this.field = this.field.filter((item) => item !== rock); // nothing else can have it now
      this.gone.add(rock.id);
    }
    this.miner.jolt();
    const axe = this.add.image(HOOK_ORIGIN.x, HOOK_ORIGIN.y, "fx:pickaxe").setScale(1 / ART_SCALE).setDepth(HOOK_DEPTH + 0.5);
    const far = Math.hypot(rock.x - axe.x, rock.y - axe.y);
    return new Promise((resolve) => {
      this.tweens.add({ targets: axe, angle: (rock.x < axe.x ? -1 : 1) * Math.round(far / 90 + 1) * 180, x: rock.x, y: rock.y, duration: 90 + far * 0.55, onComplete: () => {
        axe.destroy();
        if ("arm" in rock) {
          this.golem?.stick(rock.arm);
          this.popup(t("Right in the shoulder!"), "#ffe082", rock.x, rock.y - 70, 28);
          this.effects.chips(rock.x, rock.y, 0x9e9e9e, 10);
        } else this.crumble(rock);
        this.effects.burst(rock.x, rock.y, 0xffffff, 6);
        sound.grab("rock");
        resolve();
      } });
    });
  }

  private endLevel(sign: string, good = this.run.money >= this.run.target && !this.run.boss): void {
    this.ended = true;
    sound.stopMusic();
    this.updateHud();
    // The sign covers the wait for the result (a beaten boss had its own)
    const seen = this.bossWon ? Promise.resolve() : this.show.sign(sign, good);
    void Promise.all([this.send(() => this.api.finishLevel(this.run.run_id)), seen]).then(([result]) => {
      if (result.boss_name && this.run.boss) result.boss_name = this.run.boss.name; // the answer has it in English
      this.logLevel(result);
      if (result.passed) {
        this.tracker.best("level_reached", result.run.level);
        if (this.photo && !this.targetReached && !this.run.boss) this.tracker.add("photo_saves"); // (what the photo brought may still be on its way to the counter)
        if (this.run.won) this.tracker.best("levels_after_win", levelsAfterWin(this.run.level, this.registry.get("levels") as LevelPlan | undefined));
        this.tracker.levelPassed();
        this.remember();
      } else {
        this.tracker.flush();
        if (!this.run.practice) storeSavedRun(null); // game over
      }
      if (!this.run.practice) (this.registry.get("saveCodes") as SaveCodes | undefined)?.refresh();
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("LevelEndScene", result));
    });
  }

  private get visitLog(): VisitLog | undefined {
    return this.registry.get("visitLog") as VisitLog | undefined;
  }

  /** How the level went, for the play statistics. */
  private logLevel({ passed, money, target, caved_in }: LevelResult): void {
    if (this.run.practice) return;
    const asked = target - this.levelStartMoney;
    const reached = this.run.boss ? null : asked > 0 ? Math.max(0, Math.round((100 * (money - this.levelStartMoney)) / asked)) : 100;
    this.visitLog?.finish({ result: passed ? "passed" : "lost", reached, extra: this.extra ? (this.extra.state?.throws ?? 0) : null, caved: caved_in });
  }

  /** Note in the browser where this run is, so it can be continued after closing the page. */
  private remember(): void {
    if (!this.run.practice) storeSavedRun(this.snapshot());
  }

  private snapshot(): SavedRun {
    return {
      run_id: this.run.run_id,
      level: this.run.level,
      time_left: this.timeLeft,
      start_money: this.levelStartMoney,
      boss_clock: this.bossClock,
      salted: this.salted,
      mule_loads: this.muleLoads,
      streak: this.momentum.streak,
      primed: this.primed,
      rain_clock: this.rainClock,
      soil_clock: this.soilClock,
      ...this.tracker.tallies(),
      saved_at: Date.now(),
    };
  }

  // --- Achievements and the pause menu ----------------------------------------------------------

  /** What a level starts with: level reached, trinkets, transformations, hook form, items owned. */
  private trackLevelStart(): void {
    const t = this.tracker;
    if (!this.saved) t.startLevel(); // a continued level keeps its counts
    t.best("level_reached", this.run.level);
    t.best("trinkets_held", this.run.trinkets.length);
    t.best("transformations_active", this.run.transformations.length);
    this.run.transformations.forEach((id) => t.see("transformations_seen", id));
    if (this.run.hook_form) t.see("hook_forms", this.run.hook_form);
    t.discover([...Object.keys(this.run.upgrades), ...this.run.trinkets]);
    this.trackBuild();
    this.checkTargetReached(true); // a big surplus can already cover this level's target
  }

  /** How many of the best items you hold, and how many companions help you. */
  private trackBuild(): void {
    const held = [...Object.keys(this.run.upgrades).map((id) => this.upgradeDefs.get(id)), ...this.run.trinkets.map((id) => this.trinketDefs.get(id))];
    this.tracker.best("ss_items", held.filter((item) => item?.grade === "SS").length);
    const { mule, magpie, mole, sapper, golem, goose, pup } = this.crew;
    this.tracker.best("companions", [mule, magpie, mole, sapper, golem, goose, pup].filter(Boolean).length);
  }

  /** Stats for one collected item (called with the backend's answer). */
  private trackHaul(item: FieldItem, res: CollectResult): void {
    const t = this.tracker;
    const category = this.countsAs(item);
    if (category === "rock") t.add("rocks_collected");
    else t.add("treasure_collected");
    if (item.mineral_id === "diamond" || item.mineral_id === "mole_diamond") t.add("diamonds"); // the mole carries one
    if (category === "creature") t.add("creatures");
    if (category === "pot") t.add("pots");
    if (category === "chest") t.add("chests");
    if (res.critical) t.add("crits");
    t.add("money_earned", res.value + res.bonus);
    t.best("haul_value", res.value);
    if (res.trinket) {
      t.best("trinkets_held", this.run.trinkets.length + 1);
      t.discover([res.trinket.id]);
    }
    t.best("transformations_active", res.transformations.length);
    res.transformations.forEach((id) => t.see("transformations_seen", id));
  }

  /** The first time money reaches the target this level, note the time left. */
  private checkTargetReached(atStart = false): void {
    if (this.targetReached || this.run.money < this.run.target) return;
    this.targetReached = true;
    if (this.photo && !this.run.boss) this.tracker.add("photo_saves");
    this.tracker.best("time_left", Math.max(0, this.timeLeft));
    if (!atStart && !this.run.boss) this.show.targetReached();
  }

  private pause(ask: Omit<PauseData, "run"> = {}): void {
    if (this.ended || !this.scene.isActive()) return;
    this.tracker.flush();
    this.remember();
    this.scene.pause();
    this.scene.launch("PauseScene", { ...ask, run: this.run });
  }

  private removeSprite(id: number): void {
    this.sprites.get(id)?.destroy();
    this.sprites.delete(id);
  }

  private popup(text: string, color: string, x: number, y: number, size = 26): void {
    const label = this.add.text(x, y, text, textStyle(size, color, { fontStyle: "bold" })).setOrigin(0.5).setDepth(35).setScale(0.6 * UI_SCALE);
    this.tweens.add({ targets: label, scale: UI_SCALE, duration: 160, ease: "Back.out" });
    this.tweens.add({ targets: label, y: y - 40, alpha: 0, delay: 500, duration: 700, onComplete: () => label.destroy() });
  }

  private showError(): void {
    this.hold(false);
    this.ended = true;
    this.remember();
    const box = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(50).setScale(UI_SCALE);
    const text = IS_DEV ? "Lost connection to the backend.\nRestart it, then continue from the title." : t("Lost connection to the game server.\nYour run is saved.");
    box.add([panel(this, -330, -110, 660, 220, 0.95), this.add.text(0, -42, text, textStyle(28, "#ff8a80", { align: "center" })).setOrigin(0.5)]);
    const leave = () => {
      this.tracker.flush();
      sound.stopMusic();
      this.scene.start("BootScene");
    };
    new MenuButton(this, box, -170, 24, 340, 64, t("Back to title"), leave, 26).setFocus(true);
    this.input.keyboard?.on("keydown-SPACE", leave).on("keydown-ENTER", leave);
  }

  private updateHud(): void {
    const status: string[] = [];
    if (this.reelBoostLeft > 0) status.push(t("Turbo {n}s", { n: Math.ceil(this.reelBoostLeft) }));
    if (this.primed) status.push(this.harpoonReady ? t("Harpoon loaded") : t("Handbrake on"));
    if (this.run.gold_rush_items > 0) status.push(t("Gold Rush x{mult} ({n})", { mult: this.run.gold_rush_mult, n: this.run.gold_rush_items }));
    const e = this.run.effects;
    if (this.hotThrow || this.hotNext) status.push(t("Hot!"));
    if (e.momentum > 0) status.push(t(this.momentum.full ? "Momentum +{n}% (max)" : "Momentum +{n}%", { n: Math.round(this.momentum.boost * 100) }));
    if (!this.bossWon && this.clockRate < 1) status.push(t("Time slowed"));
    if (e.rush_bonus > 0 && this.timeLeft <= RUSH_SECONDS) status.push(t("Rush hour +{n}%", { n: Math.round(e.rush_bonus * 100) }));
    if (e.buzzer > 0 && this.timeLeft <= BUZZER_SECONDS) status.push(t("Buzzer: x2"));
    if (e.first_crit > 0 && !this.run.first_haul_done && !this.run.crits_disabled) status.push(t("First haul: crit"));
    if (e.lucky_seven > 0) status.push(LUCKY_EVERY - 1 - (this.run.hauls % LUCKY_EVERY) === 0 ? t("Next haul x3!") : t("Lucky Seven {n}/{all}", { n: this.run.hauls % LUCKY_EVERY, all: LUCKY_EVERY }));
    if (e.static_charges > 0) status.push(t("Charge {n}/{all}", { n: this.run.static_charge, all: e.static_charges }));
    if (e.dynamo > 0) status.push(this.run.dynamo >= e.dynamo ? t("Dynamo full!") : t("Dynamo {n}/{all}", { n: Math.floor(this.run.dynamo), all: e.dynamo }));
    if (e.mixed_bag > 0) {
      const bag = t("Mixed Bag {n}/{all}", { n: this.run.kinds.length, all: MIXED_KINDS });
      status.push(this.run.kinds.length > 0 ? t("{bag}: {kinds}", { bag, kinds: this.run.kinds.map(kindOfThing).join(" + ") }) : bag);
    }
    if (e.tithe > 0) status.push(t("Shrine ${n}/{all}", { n: this.run.shrine, all: SHRINE_PRICE }));
    let critLine = "";
    if (this.run.crits_disabled) critLine = t("No crits");
    else if (this.run.crit_chance > 0) critLine = t("Crit {n}%", { n: Math.round(this.run.crit_chance * 100) });
    this.hud.update({
      money: this.run.money,
      target: this.run.target,
      level: this.run.level,
      timeLeft: this.timeLeft,
      timeLimit: this.run.time_limit,
      slowed: this.clockRate < 1,
      critLine,
      status: status.join("   "),
      goal: this.bossGoal(),
    });
    const { charges, usable } = this.readiness;
    this.activeButton?.set(charges, usable);
    this.finishButton.set(!this.ended && !this.photo && !this.extra && canFinish(this.run), this.finishing);
  }

  /** Boss level: "Strip the inner plates 1/4" until the heart is exposed, then "grab it!" (a snake has its own words). */
  private bossGoal(): { text: string; share: number; done: boolean } | undefined {
    const boss = this.run.boss;
    if (!boss) return undefined;
    if (this.bossWon) return { text: `${t("{boss} defeated!", { boss: boss.name })}  ✓`, share: 1, done: true };
    if (this.rex?.inPieces) return { text: t("He's falling apart!"), share: 1, done: false };
    if (this.rex?.changed) return { text: formWords(this.rex.changed).take, share: 1, done: false };
    if (boss.fossil) return { ...boneGoal(boss.fossil, this.field), done: false };
    if (this.heartOpen) return { text: bossWords(boss).take, share: 1, done: false };
    const { stripped, toStrip } = stripProgress(boss, this.guardsLeft);
    return { text: stripGoal(boss, this.guardsLeft), share: stripped / toStrip, done: false };
  }

  /** What an item does; on its boss's level also what it does to that boss. */
  private about(item: Upgrade | Trinket): string {
    const { boss } = this.run;
    return boss && item.against?.boss === boss.id ? `${item.description}\n${matchNote(item, [boss])}` : item.description;
  }

  /** Boss level: the items in use that are a match for this boss. */
  private get matches(): (Upgrade | Trinket)[] {
    const inUse = [...this.run.equipped.flatMap((id) => this.trinketDefs.get(id) ?? []), ...Object.keys(this.run.upgrades).flatMap((id) => this.upgradeDefs.get(id) ?? [])];
    return matchesFor(inUse, this.run.boss?.id);
  }

  /** Trinkets in use and enhancements as icons at the bottom of the screen. */
  private showBuild(): void {
    const trinkets = this.run.equipped.flatMap((id) => {
      const t = this.trinketDefs.get(id);
      return t ? [{ id, name: t.name, description: this.about(t), count: 1, color: gradeColor(t) }] : [];
    });
    const item = (u: Upgrade) => ({ id: u.id, name: u.name, description: this.about(u), count: this.run.upgrades[u.id] ?? 0, color: kindColor(u) });
    const passives = Object.keys(this.run.upgrades).flatMap((id) => this.upgradeDefs.get(id) ?? []).filter((u) => u.kind !== "active");
    this.hud.setBuild(trinkets, passives.map(item), this.active && item(this.active), inBag(this.run).length);
  }

  /** The hook, its rope and everything that glows around it. */
  private drawHook(dt = 0): void {
    const h = this.hook;
    const { tipX, tipY, params, carried } = h;
    const now = this.run.transformations;
    const level = now.includes("magnetron") ? 2 : params.magnetRadius > 0 || params.lodestoneRadius > 0 ? 1 : 0;
    // King Rex's teeth: he pulls the rope over
    this.bitten = Phaser.Math.Clamp(this.bitten + (this.ropeHeld > 0 ? 9 : -9) * dt, 0, 1);
    const path = this.rex && this.bitten > 0 ? pulledAside(h.path, this.rex.teeth, this.bitten) : h.path;
    const tip = { x: tipX, y: tipY };

    // Kraken lash: a thin tentacle reaches out, wraps the loot and yanks it back.
    const lashes: Lash[] = [];
    for (const [id, pull] of this.pulls) {
      const sprite = pull.lash ? this.sprites.get(id) : undefined;
      if (!sprite) continue;
      const reach = Math.min(1, pull.t / LASH_EXTEND);
      if (reach < 1) lashes.push({ to: { x: tipX + (pull.x - tipX) * reach, y: tipY + (pull.y - tipY) * reach }, wiggle: 1 });
      else lashes.push({ to: { x: sprite.x, y: sprite.y }, wiggle: 0.4 });
    }
    this.hookView.draw(
      dt,
      { tipX, tipY, angle: h.state === "swinging" ? h.angle : h.heading, path, grip: this.clawGrip, aiming: h.state === "swinging" },
      { form: this.run.hook_form, harpoon: this.harpoonReady ? "ready" : this.harpooning ? "out" : null, magnet: level, pull: h.state === "shooting" ? params.vacuumRadius : 0, pebbles: h.pebbles, spin: ORBIT_SPIN },
      lashes,
    );

    const metal = level === 2 ? this.withinReach.filter((i) => i.metal && i.weight <= MAGNET_ALL_MAX_WEIGHT) : [];
    this.magnetView.update(dt, { level, state: h.state, tip, path, radius: params.magnetRadius, lodestone: params.lodestoneRadius, metal, carried });
    this.rattle(h.state === "shooting" ? metal.filter((i) => Math.hypot(i.x - tipX, i.y - tipY) - i.radius < params.magnetRadius * 1.7) : []);
    this.effects.grand = now.includes("demolitionist");
    const creatures = now.includes("beastmaster") ? this.withinReach.filter((i) => i.motion && this.countsAs(i) === "creature") : [];
    this.auras.update(dt, { transformations: now, state: h.state, tip, carried, creatures, timeSlowed: !this.bossWon && this.clockRate < 1 });

    this.storm.update(dt, this.stormScene());

    // Lead Line: dots along where this aim would go.
    const g = this.aimDots.clear();
    if (this.harpoonReady) this.drawSight(g);
    else if (h.state === "swinging" && params.aimLine && !this.photo) {
      const points = h.previewPath(this.field);
      points.forEach((pt, i) => {
        const fade = 1 - i / points.length;
        g.fillStyle(0x2a1607, 0.35 * fade).fillCircle(pt.x, pt.y + 1, 3.8);
        g.fillStyle(0xfff3d6, 0.35 + 0.45 * fade).fillCircle(pt.x, pt.y, 2.7);
      });
      if (this.goblin) this.leadHim(points);
    }
    if (h.state === "swinging") this.showShoulder(g);
  }

  /** Harpoon Gun: dots run along the aim to the first thing the shot would hit, and a sight closes around that (red: too heavy). */
  private drawSight(g: Phaser.GameObjects.Graphics): void {
    const { maxLiftWeight } = this.hook.params;
    const points = this.hook.previewPath(this.field, 1500, 20);
    const { target, end } = this.firstHit(points);
    const march = (this.time.now * 0.05) % 20; // the dots run toward the target
    points.slice(1, end < 0 ? undefined : end).forEach((pt, i) => {
      const [x, y] = [pt.x + Math.sin(this.hook.angle) * march, pt.y + Math.cos(this.hook.angle) * march];
      const size = i === 0 ? march / 20 : 1;
      g.fillStyle(0x2a1607, 0.55).fillCircle(x, y + 1, 5 * size);
      g.fillStyle(0xffe082, 0.95).fillCircle(x, y, 3.4 * size);
    });
    if (!target) return;
    const r = target.radius + 9 + 2 * Math.sin(this.time.now * 0.01);
    this.crosshair(g, target.x, target.y, r, target.weight > maxLiftWeight ? 0xff6e5a : 0xffe082);
  }

  private crosshair(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number): void {
    for (const [width, tint, alpha] of [[8, 0x2a1607, 0.5], [4, color, 1]] as const) {
      g.lineStyle(width, tint, alpha);
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        g.beginPath().arc(x, y, r, a - 0.45, a + 0.45).strokePath();
      }
    }
  }

  /** Lead Line against the burglar: his ghost stands where he'll be when a throw gets there. */
  private leadHim(aim: readonly { x: number; y: number }[]): void {
    const goblin = this.goblin!;
    const him = this.field.find((item) => this.isHeart(item));
    if (!him || this.bossWon) return;
    const { restLength, shootSpeed, grabRadius } = this.hook.params;
    const spot = meetingSpot(HOOK_ORIGIN.x, HOOK_ORIGIN.y, restLength + him.radius, shootSpeed, goblin.heist.forecast(LEAD_SECONDS, LEAD_STEP), LEAD_STEP);
    const onTarget = spot !== null && aim.some((pt) => Math.hypot(pt.x - spot.x, pt.y - spot.y) <= him.radius + grabRadius);
    goblin.drawGhost(spot, mineralTexture(this, this.mineral(him)), onTarget);
  }

  /** Pickaxe Throw against the golem: sights on his shoulder while a pickaxe would hit it. */
  private showShoulder(g: Phaser.GameObjects.Graphics): void {
    const axe = this.golem && this.active?.action === "smash_rock" ? this.active : null;
    if (!axe || (this.run.active_charges[axe.id] ?? 0) <= 0) return;
    const target = this.pickaxeTarget();
    if (!target || !("arm" in target)) return;
    this.crosshair(g, target.x, target.y, target.radius + 8 + 3 * Math.sin(this.time.now * 0.012), 0xffe082);
  }

  /** Magnetron: gold near the hook rattles in the ground. */
  private rattle(items: readonly HookItem[]): void {
    const now = new Set(items.map((i) => i.id));
    for (const id of this.rattling) if (!now.has(id)) this.sprites.get(id)?.setRotation(0);
    for (const item of items) this.sprites.get(item.id)?.setRotation(Math.sin(this.time.now * 0.06 + item.id) * 0.09);
    this.rattling = now;
  }
}
