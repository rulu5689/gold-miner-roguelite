"""Enhancement register entries (active / passive) and the effects they can have."""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator

from app.schemas.grade import Grade

Status = Literal["planned", "live"]

#: Tags for browsing the register. "game_changer" marks ideas that change how the game plays;
#: "ready" marks planned ideas that only use effects the game already supports (the balance
#: simulator can measure them). The rest are themes.
Tag = Literal[
    "game_changer",
    "ready",
    "hook",
    "economy",
    "time",
    "risk",
    "field",
    "crit",
    "control",
    "companion",
    "synergy",
    "structure",
    # Synergy grammar: which part of a throw an item changes
    "trajectory",  # how the hook travels
    "payload",  # what happens when it grabs something
    "trigger",  # what happens when loot reaches the miner
    "familiar",  # a companion that acts on its own
    "pact",  # a devil deal: real power for a real cost
    "charm",  # a one-shot consumable
]


class Synergy(BaseModel):
    """A named combo: owning this item together with `partner` does something extra."""

    model_config = ConfigDict(extra="forbid")

    #: Enhancement or trinket id.
    partner: str
    #: Short name for the combo, e.g. "Golden Shrapnel".
    name: str
    #: Reads well on either item's card: "Combo with your Deep Diver: ...".
    effect: str
    #: The game does it, and tells the player. (The others are ideas.)
    live: bool = False


class Against(BaseModel):
    """What an item does to one boss in particular, on top of its normal effect. It changes how you fight, it
    never adds damage, and no boss needs it."""

    model_config = ConfigDict(extra="forbid")

    #: Boss id (app/data/bosses.json).
    boss: str
    #: A hint, shown in game after the boss's name: that something is up, not what (the README has the rules).
    effect: str


#: Effects the game no longer has. Runs saved back then still list them (as every run lists every effect).
RETIRED_EFFECTS = frozenset({"feed_barrels"})


class Effects(BaseModel):
    """Numeric effects, added once per stack. Unknown keys are rejected, so typos fail loudly."""

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="before")
    @classmethod
    def drop_retired(cls, data: Any) -> Any:
        return {k: v for k, v in data.items() if k not in RETIRED_EFFECTS} if isinstance(data, dict) else data

    # Hook effects (supported in game)
    reel_speed_mult: float = 0
    shoot_speed_mult: float = 0
    grab_radius: float = 0
    magnet_radius: float = 0
    #: How many items magnets, pebbles and the lodestone may stick to the hook per throw (capped).
    stick_capacity: float = 0
    capacity: int = 0
    max_lift_weight: float = 0
    strength: float = 0
    #: Turn rate (rad/s) toward treasure in front of the hook while shooting.
    homing: float = 0
    #: Every liftable item (rocks too) within this distance of the tip is pulled in; carries any size.
    vacuum_radius: float = 0
    #: 1 = the hook shreds rocks it touches and keeps going (Bore Drill).
    drill: float = 0
    #: 1 = the hook keeps going after grabbing items of any size, up to capacity (Kraken).
    grab_any_size: float = 0
    # Trajectories: how the hook travels (they stack)
    #: Boomerang Line: the path curls with this radius, px (0 = straight).
    curve_radius: float = 0
    #: Serpentine Line: wave amplitude in radians (0 = straight).
    wave: float = 0
    #: Ricochet: bounces off the side and bottom walls, each aimed at the nearest treasure.
    wall_bounces: float = 0
    #: Wanderer: bounces off those walls that take no aim; after one the hook flies dead straight.
    plain_bounces: float = 0
    #: Pinball Claw: bounces off barrels and snakes.
    obstacle_bounces: float = 0
    #: Gravity Well: turn rate (rad/s) toward heavy treasure.
    gravity: float = 0
    #: Chain Hook: after a grab, leap to the nearest item this close, px.
    chain_radius: float = 0
    #: ... with this chance (0 to 1), once per throw.
    chain_chance: float = 0
    #: Orbiting Pebbles: how many pebbles circle the tip.
    orbiters: float = 0
    #: Phase Hook: pass through rocks, barrels and snakes.
    phase: float = 0
    #: Lead Line: 1 = a dotted line shows where the throw would go while you aim.
    aim_line: float = 0
    #: Sandworm, Kraken: the hook squirms while you aim (0 = a steady swing, 1 = a wild one).
    squirm: float = 0
    #: Steady Hands: how much slower the hook swings through the middle (0.15 = 15%).
    steady: float = 0
    #: Safety Net: a hook with nothing on it comes back this much faster (2 = three times as fast).
    empty_reel: float = 0
    # Run effects
    crit_chance: float = 0
    #: Ruby Amulet: critical hits pay x(2 + this).
    crit_mult: float = 0
    time_bonus: float = 0
    value_mult: float = 0
    #: Gem Pouch: extra value for gems and anything holding one (added to value_mult).
    gem_value: float = 0
    #: Dynamite Belt: extra uses per level for the active enhancement.
    extra_charges: float = 0
    #: Fraction of each haul's money that is lost (Sandworm eats it).
    loot_eaten: float = 0
    #: Chance per throw that all of it is lost (Sandworm swallows the whole haul).
    swallow_chance: float = 0
    #: Rocks pay at least this much per unit of weight (Midas Claw: priced like gold).
    rock_value_per_weight: float = 0
    #: 1 = critical hits are disabled for the run.
    no_crit: float = 0
    #: Blasting Cap: every grab blasts rocks within this radius of the grabbed item, px.
    blast_on_grab: float = 0
    #: Alchemist's Touch: chance a grabbed gold nugget becomes a gem (worth 3x).
    transmute_chance: float = 0
    #: Echo Grab: chance a grab leaves a copy of the item behind.
    echo_chance: float = 0
    #: Leech Line: seconds added per treasure grabbed.
    time_per_grab: float = 0
    #: Static Charge: grabs needed to unleash lightning (it pulls the nearest treasure onto the hook).
    static_charges: float = 0
    #: Gem Spark: once a throw, grabbing a gem pulls the nearest other gem within this many px along.
    gem_lightning: float = 0
    #: Dynamo: after this much weight brought back, the next grab sends a bolt down the rope that pulls in treasure.
    dynamo: float = 0
    #: Storm in a Bottle: gems that lightning pulls onto the hook on the first throw of every level.
    opening_bolts: float = 0
    #: Superconductor: every bolt leaps on to one more treasure within this many px (once a throw).
    conduct: float = 0
    #: Prism Claw: grabbing a gem boosts the 3 nearest gold nuggets by this share.
    prism_boost: float = 0
    #: Coin Fountain: every this many hauls, small gold sprays back into the field.
    fountain_every: float = 0
    #: Coin Fountain: how many nuggets each fountain sprays.
    fountain_count: float = 0
    #: Greedy Gut: hauls worth $400+ add this much value for the rest of the run.
    big_haul_bonus: float = 0
    #: Hot Streak: this many treasure hauls in a row make the next throw reel 3x faster.
    hot_streak: float = 0
    #: Momentum: reel speed for every throw in a row that brings something back, 0.1 = +10% (the frontend keeps count).
    momentum: float = 0
    #: Momentum: ... and altogether, 1 = twice as fast.
    momentum_max: float = 0
    #: Tithe Shrine: share of each haul set aside; $500 in the shrine buys a trinket at level end.
    tithe: float = 0
    #: Crit Cascade: 1 = a critical hit gives the active enhancement one more use.
    crit_refill: float = 0
    #: Knockout Coin: 1 = hauls worth $300+ knock the rock nearest the winch out of the field.
    knockout: float = 0
    #: Jackpot Bell: a throw bringing back 3+ items is worth (1 + this) times as much.
    jackpot_mult: float = 0
    #: Scrap Baron: 1 = every 5 rocks brought back pay $250 and add 1% value.
    scrap_baron: float = 0
    #: Family Heirloom: value added for each level passed without using an active.
    heirloom_bonus: float = 0
    #: Gold Rain Totem: small gold nuggets that fall every 20 seconds (3 times a level).
    gold_rain: float = 0
    #: Golden Soil: every this many seconds a nugget grows one size (`grows_into` in minerals.json).
    golden_soil: float = 0
    #: Crystal Garden: 1 = a crystal grows back once its last shard is collected.
    crystal_regrow: float = 0
    #: Mimic Pup: rocks brought back per chest roll (trinket or gold).
    mimic_rocks: float = 0
    #: Demolitionist: explosions this much bigger.
    blast_mult: float = 0
    #: Demolitionist: small gold nuggets each explosion leaves behind.
    blast_gold: float = 0
    #: Tycoon: seconds added for every $1,000 earned in a level.
    time_per_1000: float = 0
    #: Chronomancer: how much slower time runs while treasure is being reeled in (0.5 = half speed, 1 = it stands still).
    reel_pauses_timer: float = 0
    #: Lodestone Core: while reeling, carried items pull small gold this close onto the hook, px.
    lodestone_radius: float = 0
    #: Magnetron: 1 = the magnet pulls every treasure, not just small gold.
    magnet_all: float = 0
    #: Kraken: once a throw, small loot within this many px of the tip gets lashed onto the hook (0 = off).
    reach: float = 0
    #: Phoenix: 1 = a rock the hook burns through leaves gold (`melts_into` in minerals.json; goes with `drill`).
    melt_rocks: float = 0
    # Money
    #: Bounty Board: each level one treasure is wanted; bringing it back pays this much extra.
    bounty: float = 0
    #: Lucky Seven: 1 = every 7th item brought back pays triple, bonuses included.
    lucky_seven: float = 0
    #: Treasure Map: every level hides an idol worth this share of the level's quota.
    idol: float = 0
    #: Interest: share of your money added at the end of a level (on $8,000 at most).
    interest: float = 0
    #: Rush Hour: extra value in the last 10 seconds of a level.
    rush_bonus: float = 0
    #: Buzzer Beater: what gets home in the last 10 seconds pays this much on top (1 = double), critical hits and all.
    buzzer: float = 0
    #: Loose Change: money at the start of every level.
    level_money: float = 0
    #: Rock Hammer: extra value for rocks (2 = worth three times as much).
    rock_value: float = 0
    #: Demolition Expert: 1 = rocks destroyed by a blast pay their value.
    blast_pay: float = 0
    #: Four-Leaf Clover: 1 = the first item of every level is a critical hit.
    first_crit: float = 0
    #: Deep Diver: extra value for what lies in the lowest third of the ground.
    deep_value: float = 0
    #: Mixed Bag: three different kinds of things in a row pay this much.
    mixed_bag: float = 0
    #: Gambler's Coin: a coin is flipped for every item brought back. Heads adds this share of its value...
    flip_win: float = 0
    #: ...and tails takes this share away.
    flip_loss: float = 0
    #: Pact of Echoes: this many more enhancements to choose from after a level.
    extra_cards: float = 0
    #: Skeleton Key: golden chests (the Mimic Pup's too) hold this much more gold, and pay it even when there's a trinket inside.
    chest_gold: float = 0
    #: Insurance Policy: a level that ends at most this share of its quota short of the target is paid up, once.
    insurance: float = 0
    # The ground
    #: Sandstone: rocks are this much smaller (0.25 = a quarter)...
    rock_shrink: float = 0
    #: ...and this much lighter.
    rock_lighten: float = 0
    # Time
    #: Hourglass Sand: seconds added per rock brought back.
    time_per_rock: float = 0
    #: Old Camera: 1 = when time runs out, the hook and the companions still finish what they're doing.
    photo_finish: float = 0
    #: Smelling Salts: once a level, this many more seconds if time runs out short of the goal.
    second_wind: float = 0
    #: Snake Boots: 1 = snake bites cost no time.
    bite_proof: float = 0
    # Creatures and companions
    #: Snake Charmer: snakes don't bite, and sell for this much (0 = off).
    charm_snakes: float = 0
    #: Creatures move this much slower (0.5 = half speed).
    creature_slow: float = 0
    #: Extra value for creatures (1 = worth double).
    creature_value: float = 0
    #: Mole Companion: 1 = a mole fetches a small nugget every few seconds.
    mole: float = 0
    #: Mole Sapper: a mole with a shovel heaves the most valuable treasure this much closer to the winch, px.
    sapper: float = 0
    #: Rock Golem companion: 1 = a little golem stomps a rock to pieces every few seconds.
    golem: float = 0
    #: Storm Cloud: every this many seconds a little cloud strikes the treasure below it and pulls it onto the hook.
    storm_cloud: float = 0
    #: Golden Goose: it lays a golden egg every this many items brought back.
    goose_every: float = 0
    #: Magpie: 1 = after an empty throw, a magpie fetches the small nugget nearest to where the hook turned back.
    magpie: float = 0
    #: Pack Mule: this many heavy loads a level come up at full speed.
    mule_loads: float = 0
    #: Beastmaster: companions work this much faster (1 = twice as often).
    companion_speed: float = 0
    # Against one boss (see Against)
    #: Rock Hammer: 1 = pulling an outer plate off the Rock Golem cracks the ones next to it, and cracked
    #: plates crumble when the hook touches them.
    crack_plates: float = 0
    #: Snake Boots: when the Rock Snake hisses, its tail is pinned for this many seconds, instead of a dash.
    pin_tail: float = 0
    #: Snake Charmer: every this many seconds the charm confuses the Rock Snake...
    confuse_every: float = 0
    #: ...and it stays where it is for this many.
    confuse_seconds: float = 0
    #: Loose Change: every this many heists the Nugget Burglar goes for coins you toss him.
    bait_every: float = 0
    #: Mimic Pup: every this many seconds the pup runs off with one of King Rex's loose bones.
    fetch_bones: float = 0
    #: Dynamite Belt: whatever bursts on Big Gus's belt takes this many more pieces along on either side.
    burst_reach: float = 0
    #: Rubber Band: when King Rex bites the rope it snaps back, and he's dazed for this many seconds.
    rope_snap: float = 0

    def used_fields(self) -> set[str]:
        return {name for name in type(self).model_fields if getattr(self, name) != 0}

    @property
    def extra_items(self) -> float:
        """How many more items a throw can bring back at most (Chain Hook's leap is one, and so is a bolt that pulls)."""
        leaps = sum(effect > 0 for effect in (self.chain_radius, self.static_charges, self.gem_lightning, self.dynamo, self.storm_cloud, self.conduct))
        return self.capacity + self.stick_capacity + self.opening_bolts + leaps


class Enhancement(BaseModel):
    """Register 1 entry.

    passive: always-on once picked (e.g. Quick Reel). Uses `effects`.
    active:  the player triggers it during a level, `charges` times per level. Uses `action` + `params`.
             A run holds one at a time.
    charm:   a one-shot consumable found in chests and pots, used once whenever you like. Uses `action`.
    """

    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    kind: Literal["passive", "active", "charm"]
    status: Status
    max_stacks: int = Field(default=1, ge=1)
    effects: Effects = Field(default_factory=Effects)
    #: Active only: what happens when triggered, e.g. "add_time", "destroy_carried".
    action: str | None = None
    #: Active only: numbers for the action, e.g. {"seconds": 10}.
    params: dict[str, float] = Field(default_factory=dict)
    #: Active only: uses per level.
    charges: int | None = Field(default=None, ge=1)
    #: Hook forms transform the hook (look + behavior). A run can only have one form.
    hook_form: str | None = None
    #: Hook forms that leave it nothing to do: it isn't offered once the run has one of them.
    useless_with: list[str] = Field(default_factory=list)
    #: Not offered before this level.
    min_level: int = Field(default=1, ge=1)
    #: How strong it is; that decides how often it turns up (app/data/grades.json). Every live enhancement has one.
    grade: Grade | None = None
    tags: list[Tag] = Field(default_factory=list)
    #: Named combos with other items.
    synergies: list[Synergy] = Field(default_factory=list)
    #: The boss it's a match for, and how.
    against: Against | None = None
    #: Free-text design notes (any language). Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_kind(self) -> "Enhancement":
        if self.kind == "charm" and self.action is None:
            raise ValueError(f"{self.id}: charms need an `action`")
        if self.kind == "active" and (self.action is None or self.charges is None):
            raise ValueError(f"{self.id}: active enhancements need `action` and `charges`")
        if self.kind == "passive" and (self.action is not None or self.charges is not None or self.params):
            raise ValueError(f"{self.id}: passive enhancements use `effects`, not `action`/`charges`/`params`")
        return self


def _without_retired_fields(card: Any) -> Any:
    if not isinstance(card, dict):
        return card
    card = {k: v for k, v in card.items() if k in Enhancement.model_fields}
    if isinstance(card.get("effects"), dict):
        card["effects"] = {k: v for k, v in card["effects"].items() if k in Effects.model_fields}
    return card


#: An enhancement inside a run. A run that was saved by an older version may have fields that are gone.
SavedEnhancement = Annotated[Enhancement, BeforeValidator(_without_retired_fields)]


class HookModifiers(BaseModel):
    """How the run's upgrades change the hook. The frontend applies these to its base hook numbers."""

    reel_speed_mult: float = 1.0
    shoot_speed_mult: float = 1.0
    #: Extra grab distance in px.
    grab_radius: float = 0
    #: Small gold within this distance of the hook tip is pulled in (0 = off).
    magnet_radius: float = 0
    #: How many items magnets, pebbles and the lodestone may stick to the hook per throw (capped).
    stick_capacity: float = 0
    #: How many small items one throw can carry.
    capacity: int = 1
    #: Items heavier than this cannot be lifted.
    max_lift_weight: float = 10
    #: Extra strength: heavy loads slow the reel less.
    strength: float = 0
    #: Turn rate (rad/s) toward treasure while shooting (0 = off).
    homing: float = 0
    #: Pull radius for every liftable item, any size (0 = off).
    vacuum_radius: float = 0
    #: > 0: rocks the hook touches are shredded and the hook keeps going.
    drill: float = 0
    #: > 0: carries items of any size up to capacity.
    grab_any_size: float = 0
    #: Lodestone Core: while reeling, carried items pull small gold this close onto the hook, px.
    lodestone_radius: float = 0
    #: Magnetron: 1 = the magnet pulls every treasure, not just small gold.
    magnet_all: float = 0
    #: Kraken: once a throw, small loot within this many px of the tip gets lashed onto the hook (0 = off).
    reach: float = 0
    #: Boomerang Line: the path curls with this radius, px (0 = straight).
    curve_radius: float = 0
    #: Serpentine Line: wave amplitude in radians (0 = straight).
    wave: float = 0
    #: Ricochet: bounces off the side and bottom walls, each aimed at the nearest treasure.
    wall_bounces: float = 0
    #: Wanderer: bounces off those walls that take no aim; after one the hook flies dead straight.
    plain_bounces: float = 0
    #: Pinball Claw: bounces off barrels and snakes.
    obstacle_bounces: float = 0
    #: Gravity Well: turn rate (rad/s) toward heavy treasure.
    gravity: float = 0
    #: Chain Hook: after a grab, leap to the nearest item this close, px.
    chain_radius: float = 0
    #: ... with this chance (0 to 1), once per throw.
    chain_chance: float = 0
    #: Orbiting Pebbles: how many pebbles circle the tip.
    orbiters: float = 0
    #: Phase Hook: pass through rocks, barrels and snakes.
    phase: float = 0
    #: Lead Line: 1 = show where the throw would go while aiming.
    aim_line: float = 0
    #: Sandworm, Kraken: the hook squirms while you aim (0 = a steady swing, 1 = a wild one).
    squirm: float = 0
    #: Steady Hands: how much slower the hook swings through the middle (0.15 = 15%).
    steady: float = 0
    #: Safety Net: a hook with nothing on it comes back this much faster (2 = three times as fast).
    empty_reel: float = 0
