from typing import Annotated, Literal

from pydantic import BaseModel, Field

from app.schemas.boss import BossState, BurglarState, FormState
from app.schemas.cave_in import RoofState
from app.schemas.gem import RunGems
from app.schemas.market import Market
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Effects, HookModifiers, SavedEnhancement


#: How many trinkets can take effect at once.
TRINKET_SLOTS = 3
MAX_TRINKETS = 10


class Motion(BaseModel):
    """A creature's path: x = x0 + sway * sin(speed * t + phase), y = y0 + bob * sin(2 * speed * t + phase).

    t is seconds since the level started. The frontend moves the creature; (x, y) stay the spawn point.
    """

    sway: float
    bob: float
    speed: float
    phase: float


class FieldItem(BaseModel):
    """A concrete object placed in a level. Coordinates are in world units (1440 x 810)."""

    id: int
    mineral_id: str
    x: float
    y: float
    radius: float
    weight: float
    value: int
    motion: Motion | None = None
    #: Crystal shards remember the crystal they came from (Crystal Garden).
    parent_id: int | None = None
    #: Alchemist's Touch turned this nugget to stone: it's worth (and counts as) a rock.
    petrified: bool = False
    #: Alchemist's Touch turned this nugget into a gem (Gem Pouch counts it).
    transmuted: bool = False
    #: Smelter turned this rock into gold (it no longer counts as a rock).
    smelted: bool = False
    #: Rides on a boss snake, this far behind its head along the path (0 = the head), or on a furnace's belt, this
    #: far behind the place where its front piece started. None once it's off.
    behind: float | None = None
    #: On a furnace's belt: the rock this piece of gold was made of, whose place in the row it takes.
    replaces: int | None = None
    #: On a boss fossil: which place on its skeleton it's in (BoneSlot.id, "skull" or "belly"). None once it's off.
    bone: str | None = None
    #: The player's hook has it (it stays listed until it's hauled in), so nobody else can take it.
    hooked: bool = False
    #: It lay in the lowest third of the ground until something lifted it out: for a Deep Diver it still counts as deep.
    from_deep: bool = False
    #: Rock Hammer cracked this golem plate: it crumbles when the hook touches it.
    cracked: bool = False
    #: Golden Soil has it: it was a small nugget once, and keeps growing until it's brought home.
    grown: bool = False


class RunState(BaseModel):
    #: Run-long value bonus earned so far from Greedy Gut and Family Heirloom (each is capped).
    greedy_total: float = 0
    heirloom_total: float = 0
    #: A practice run: one chosen level, then it's over (no achievements).
    practice: bool = False
    #: The boss on this level (app/data/bosses.json), if it's a boss level.
    boss: BossState | None = None
    #: This level's theme (see app/data/setpieces.json): id, name and a one-line description.
    archetype: str = ""
    archetype_name: str = ""
    archetype_blurb: str = ""
    #: Achievements unlocked when the run started (they widen the trinket pool).
    unlocked: list[str] = Field(default_factory=list)
    """Full, serializable state of one run."""

    run_id: str
    seed: int
    level: int = Field(ge=1)
    money: int = Field(ge=0)
    target: int
    #: Seconds for the current level (base + time bonuses).
    time_limit: int
    #: "won": the last boss is beaten, and you can go home or dig on (the next level is ready).
    status: Literal["playing", "choosing_upgrade", "won", "game_over"]
    #: The last boss is beaten: this run counts as won, whatever happens after that.
    won: bool = False
    items: list[FieldItem]
    #: Enhancement id -> number of stacks owned (passive ones, and one active at most).
    upgrades: dict[str, int] = Field(default_factory=dict)
    #: Trinket ids owned, in the order found. Owning one isn't enough: only `equipped` ones work.
    trinkets: list[str] = Field(default_factory=list)
    #: The trinkets that take effect (at most `trinket_slots`), swapped between levels. The rest are
    #: in the bag.
    equipped: list[str] = Field(default_factory=list)
    trinket_slots: int = TRINKET_SLOTS
    #: The most trinkets a run can hold, in use or in the bag: with that many, no more turn up.
    max_trinkets: int = MAX_TRINKETS
    #: Active enhancement id -> uses left (one entry, or none).
    active_charges: dict[str, int] = Field(default_factory=dict)
    #: Gold Rush: how many more collected items get `gold_rush_mult`.
    gold_rush_items: int = 0
    gold_rush_mult: float = 1
    #: Gems brought home, by mineral: each kind helps for the rest of the run (app/data/gems.json).
    gems: dict[str, int] = Field(default_factory=dict)
    #: Runs saved before that only knew what their rubies added up to.
    crit_from_items: float = 0

    # Derived from upgrades + equipped trinkets + gems; stored so the frontend can use them directly.
    gem_bonuses: list[RunGems] = Field(default_factory=list)
    hook: HookModifiers = Field(default_factory=HookModifiers)
    #: Chance (0-1) that a collected item is worth double.
    crit_chance: float = 0
    #: Extra item value, 0.1 = +10%.
    value_mult: float = 0
    #: Fraction of each haul lost (Sandworm).
    loot_eaten: float = 0
    #: Rocks pay at least this much per unit of weight (Midas Claw).
    rock_value_per_weight: float = 0
    #: Critical hits are disabled (Midas Claw).
    crits_disabled: bool = False
    #: Current hook form, e.g. "sandworm" (None = normal hook).
    hook_form: str | None = None

    #: Id for the next item created mid-level (crystal shards, fountains, echoes, ...).
    next_item_id: int = 0
    #: Every effect the run has (upgrades + equipped trinkets + transformations), summed.
    effects: Effects = Field(default_factory=Effects)
    #: Transformations currently active.
    transformations: list[str] = Field(default_factory=list)
    #: Value gained during the run (Greedy Gut, Scrap Baron, Family Heirloom).
    bonus_value_mult: float = 0
    # Counters for triggers
    static_charge: int = 0
    #: Dynamo: the weight brought back since the last bolt.
    dynamo: float = 0
    hauls: int = 0
    streak: int = 0
    #: Mixed Bag: the different kinds of things brought back in a row so far.
    kinds: list[str] = Field(default_factory=list)
    shrine: int = 0
    scrap: int = 0
    rocks_fed: int = 0
    rains: int = 0
    #: Golden Soil: how often something has grown on this level.
    growths: int = 0
    used_active: bool = False
    #: Bounty Board: the item that's wanted on this level.
    bounty_id: int | None = None
    #: Something was brought back on this level already (Four-Leaf Clover is for the first one).
    first_haul_done: bool = False
    #: How often each companion has helped on this level.
    companion_uses: dict[str, int] = Field(default_factory=dict)
    #: Crystals that already grew back (or grew from a regrowth), so they don't regrow again.
    regrown: list[int] = Field(default_factory=list)
    #: S and SS enhancements that were offered and not picked: they don't come back in this run.
    passed_on: list[str] = Field(default_factory=list)
    #: Offered after passing a level, while status is "choosing_upgrade".
    upgrade_choices: list[SavedEnhancement] = Field(default_factory=list)
    #: Open after beating a boss, before the upgrade is chosen.
    market: Market | None = None
    #: Money when this level began.
    start_money: int | None = None
    #: One more rock: the extra throws, once the clock has run out with the target reached.
    roof: RoofState | None = None


class PracticeRequest(BaseModel):
    """Start on any level, to try it out (doesn't count toward achievements)."""

    level: int = Field(ge=1, le=30)
    #: A theme id (app/data/setpieces.json), or None for any.
    archetype: str | None = None
    #: "typical": start with the upgrades a typical run has by this level; "matched": those, plus every item that
    #: is a match for this level's boss; "none": a plain hook.
    build: Literal["typical", "matched", "none"] = "typical"


class CreateRunRequest(BaseModel):
    seed: int | None = Field(default=None, ge=0)
    #: Play one chosen level instead of a full run.
    practice: PracticeRequest | None = None
    #: Achievements the player has unlocked (they add trinkets to the drop pool).
    achievements: list[str] = Field(default_factory=list, max_length=500)


#: How far a boss snake has slid along its path, a burglar has run along his route, a fossil has walked, or a
#: furnace's belt has come when something happened (see `travelled` in SnakeState, BurglarState, FossilState and
#: BeltState).
BossAt = Annotated[float, Field(ge=0, allow_inf_nan=False)]


#: Seconds left on the level's clock (the frontend keeps it).
TimeLeft = Annotated[float, Field(ge=0, allow_inf_nan=False)]


class CompanionRequest(BaseModel):
    """A companion got to work: the mole or the magpie on a small nugget, the golem on a rock, the pup on a boss's loose
    bone, the sapper on a treasure."""

    who: Literal["mole", "magpie", "golem", "pup", "sapper"]
    item_id: int
    boss_at: BossAt | None = None


class CompanionResponse(BaseModel):
    who: str
    item_id: int
    #: What the mole's or the magpie's nugget paid.
    value: int = 0
    money: int
    #: One more rock: what's in the pot now.
    pot: int = 0
    #: What the golem left behind.
    spawned: list[FieldItem] = Field(default_factory=list)
    #: Where the sapper left the treasure (None: there was no room to move it).
    moved: tuple[float, float] | None = None


class ItemRequest(BaseModel):
    item_id: int
    #: Sent on the level of a boss that moves.
    boss_at: BossAt | None = None


class ItemsRequest(BaseModel):
    item_ids: list[int] = Field(min_length=1, max_length=50)
    #: Sent on the level of a boss that moves.
    boss_at: BossAt | None = None


class GrabRequest(ItemRequest):
    #: The full Dynamo let go on this grab: its bolt pulls something along.
    dynamo: bool = False


class BossActionRequest(BaseModel):
    boss_at: BossAt | None = None


class CollectRequest(BaseModel):
    item_id: int
    #: How many items the same throw brought back (Jackpot Bell).
    haul_size: int = Field(default=1, ge=1)
    boss_at: BossAt | None = None
    time_left: TimeLeft | None = None


class HaulRequest(BaseModel):
    #: What one throw brought back, in order. Far more than any hook can carry.
    item_ids: list[int] = Field(min_length=1, max_length=50)
    #: How many items the throw had caught (Jackpot Bell), when a blast took some of them on the way up.
    haul_size: int | None = Field(default=None, ge=1)
    boss_at: BossAt | None = None
    #: Seconds left on the clock when it was delivered (Rush Hour).
    time_left: TimeLeft | None = None


class GrabResponse(BaseModel):
    item_id: int
    #: The grabbed item's value now (Alchemist's Touch may have changed it).
    value: int
    transmuted: bool = False
    #: Alchemist's Touch turned it to stone instead (now worth a rock of its weight).
    petrified: bool = False
    #: Echo Grab left a copy (it is in `spawned`).
    echoed: bool = False
    #: Static Charge fired: pull the nearest treasure onto the hook.
    lightning: bool = False
    #: Dynamo: how full it is now (empty, if it let go).
    dynamo: float = 0
    #: Static Charge counter after this grab.
    static_charge: int = 0
    #: Seconds to add to the clock (Leech Line).
    time_bonus: float = 0
    destroyed_ids: list[int] = Field(default_factory=list)
    spawned: list[FieldItem] = Field(default_factory=list)
    #: Items whose value changed (Prism Claw): item id -> new value.
    boosted: dict[int, int] = Field(default_factory=dict)
    #: Rock Hammer: plates of a golem boss that cracked.
    cracked_ids: list[int] = Field(default_factory=list)
    #: Demolition Expert: what the blast paid, and the money after it.
    paid: int = 0
    money: int = 0
    #: One more rock: what's in the pot now.
    pot: int = 0
    burglar: BurglarState | None = None


class SpawnResponse(BaseModel):
    spawned: list[FieldItem]


class GrowResponse(BaseModel):
    #: The nugget, one size up (None: there was no room for it).
    grown: FieldItem | None = None


class CollectResponse(BaseModel):
    value: int
    money: int
    #: One more rock: what's in the pot now.
    pot: int = 0
    critical: bool
    crit_chance: float
    gold_rush_items: int
    #: Money lost to the hook form (Sandworm eats part of the loot).
    eaten: int = 0
    #: The Sandworm swallowed this whole throw: nothing of it reached the miner, and `eaten` is all it was worth.
    swallowed: bool = False
    #: Set when a golden chest (or the Mimic Pup) dropped a trinket.
    trinket: Trinket | None = None
    #: The trinkets in use now (a new one goes to the bag when every slot is taken).
    equipped: list[str] = Field(default_factory=list)
    #: Current hook modifiers (changes when a trinket affects the hook).
    hook: HookModifiers
    #: Items that appeared (Coin Fountain, Crystal Garden) and items removed (Knockout Coin).
    spawned: list[FieldItem] = Field(default_factory=list)
    destroyed_ids: list[int] = Field(default_factory=list)
    #: Dynamite Belt, found mid-level: your active gained this many uses.
    charges_added: int = 0
    #: Crit Cascade refilled this active.
    refilled: str | None = None
    #: Hot Streak: the next throw reels 3x faster.
    hot: bool = False
    #: Dynamo: how full it is now.
    dynamo: float = 0
    #: Extra money paid on top of the haul (Scrap Baron, Mimic Pup gold) and what it was for.
    bonus: int = 0
    bonus_reason: str = ""
    #: Seconds to add to the clock (Hourglass Sand).
    time_bonus: float = 0
    #: Lucky Seven: this one paid triple, `bonus` included. `hauls` counts every item brought back in the run.
    lucky: bool = False
    hauls: int = 0
    #: Buzzer Beater: it got home in the last seconds and paid double.
    buzzer: bool = False
    #: This was the treasure on the Bounty Board.
    bounty: bool = False
    #: Gambler's Coin: how it fell for this item ("": nobody flipped one).
    coin: Literal["", "heads", "tails"] = ""
    #: Mixed Bag: the different kinds in a row so far.
    kinds: list[str] = Field(default_factory=list)
    #: What the run's gems add up to, this one included.
    gem_bonuses: list[RunGems] = Field(default_factory=list)
    #: Money saved in the Tithe Shrine this level.
    shrine: int = 0
    #: This was the boss's heart: the boss is defeated and the level is won.
    boss_defeated: bool = False
    transformations: list[str] = Field(default_factory=list)
    effects: Effects = Field(default_factory=Effects)


class HaulResponse(BaseModel):
    #: One entry per item, in the order they were paid out, each with the state right after it. An item
    #: that an earlier one of the same haul knocked away is missing.
    items: list["CollectedItem"]


class CollectedItem(CollectResponse):
    item_id: int


class BossActionResponse(BaseModel):
    #: "throw" (rocks hurled into the field), "slam" (nuggets shaken loose), "regrow" (plates grow
    #: back), "barrels" (a snake's TNT is topped up), "rocks" (food drops on its path), "dash" (it speeds up),
    #: "heist" (a burglar sets out on the route in `burglar`), "stomp" (a fossil shakes rocks loose), "sweep",
    #: "bite", "pinch" (its tail, its jaws and its claw: the frontend does the rest), "pinned" (Snake Boots stopped the dash),
    #: "lever" (a furnace's belt hurries), "helpless" (a golem that needs an arm it can't lift) or "none" (defeated, or out of attacks).
    action: str
    spawned: list[FieldItem] = Field(default_factory=list)
    burglar: BurglarState | None = None
    #: Golem: how many attacks its left and right arm still sit out.
    arms_out: tuple[int, int] = (0, 0)


class ChangeResponse(BaseModel):
    """A boss fossil turned into something else."""

    #: None: it's beaten, or a fight from before it could.
    form: FormState | None
    #: What fell out of it (its treasure), where it lies now.
    fallen: list[FieldItem] = Field(default_factory=list)


class ChooseUpgradeRequest(BaseModel):
    upgrade_id: str


class EquipTrinketsRequest(BaseModel):
    #: Every trinket that should be in use (owned ones, at most the run's `trinket_slots`).
    trinket_ids: list[str] = Field(max_length=50)


class UseActiveRequest(BaseModel):
    enhancement_id: str
    #: destroy_carried: the items the hook is carrying. thunderbolt: the rocks in its way, and the treasure behind them.
    #: random_pull: everything there is to see in the ground.
    item_ids: list[int] = Field(default_factory=list)
    #: explode_at_hook: hook tip position.
    x: float | None = None
    y: float | None = None
    #: smash_rock: the pickaxe hit a golem boss's shoulder instead of a rock.
    arm: Literal["left", "right"] | None = None
    boss_at: BossAt | None = None


class UseActiveResponse(BaseModel):
    enhancement_id: str
    action: str
    params: dict[str, float]
    charges_left: int
    destroyed_ids: list[int] = Field(default_factory=list)
    spawned: list[FieldItem] = Field(default_factory=list)
    gold_rush_items: int
    #: Smelter: items whose value changed: item id -> new value.
    revalued: dict[int, int] = Field(default_factory=dict)
    #: Seismograph: where the items lie that the quake moved.
    moved: dict[int, tuple[float, float]] = Field(default_factory=dict)
    #: Lucky Dip: the item it came up with.
    picked: int | None = None
    #: Demolition Expert: what the blast paid, and the money after it.
    paid: int = 0
    money: int = 0
    #: One more rock: what's in the pot now.
    pot: int = 0
    burglar: BurglarState | None = None


class ShatterResponse(BaseModel):
    #: The shards that scattered from the crystal; they are now on the field.
    shards: list[FieldItem]


class ExplodeResponse(BaseModel):
    destroyed_ids: list[int]
    #: Demolitionist: gold left behind by the blast. A burglar boss: loot knocked out of his sack.
    spawned: list[FieldItem] = Field(default_factory=list)
    #: Demolition Expert: what the blast paid (a furnace's belt: what the gold that burst paid), and the money after it.
    paid: int = 0
    money: int = 0
    #: One more rock: what's in the pot now.
    pot: int = 0
    #: The burglar on this level after this (his sack may have changed).
    burglar: BurglarState | None = None


class LevelResult(BaseModel):
    passed: bool
    money: int
    target: int
    #: The run after the level: advanced to the next level if passed, game over otherwise.
    run: RunState
    #: Tithe Shrine paid out this trinket.
    shrine_trinket: Trinket | None = None
    #: Family Heirloom grew (value added).
    heirloom: float = 0
    #: Interest earned on your money (already in the run's money).
    interest: int = 0
    #: What the Insurance Policy paid to reach the target (already in the run's money). `money` is what you had without it.
    insured: int = 0
    #: A boss level: the boss's name, and whether it was defeated (that's what passes the level).
    boss_name: str = ""
    boss_defeated: bool = False
    #: One more rock: the pot you cashed out (already in `money`), or what was in it when the roof fell in.
    pot: int = 0
    pot_lost: int = 0
    caved_in: bool = False
