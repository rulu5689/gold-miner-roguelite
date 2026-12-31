"""Boss levels (app/data/bosses.json) and a boss's state during a run."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

BossAction = Literal["throw", "slam", "regrow", "barrels", "rocks", "dash", "heist", "stomp", "sweep", "bite", "lever"]


class PlateLayer(BaseModel):
    """One ring of armour plates around the heart, or one stretch of stones along a snake's body."""

    #: Mineral id of this layer's plates (a different one per layer, so they look and count apart).
    plate: str
    plates: int = Field(ge=1, le=16)
    #: Rings: distance of the plates from the heart (world px).
    ring_radius: float = Field(default=0, ge=0)
    #: Snakes: length of body each stone takes up (world px).
    spacing: float = Field(default=0, ge=0)


class SnakeSpec(BaseModel):
    """What makes a boss a snake: it slides along a loop through the field with its armour in a row."""

    #: World px per second along its path.
    speed: float = Field(gt=0)
    #: Distance from the head to the first stone behind it.
    head_gap: float = Field(gt=0)
    #: "dash": it goes this much faster for this many seconds.
    dash_mult: float = Field(default=1, ge=1)
    dash_seconds: float = Field(default=0, ge=0)
    #: Speed once its head can be taken (it's staggered).
    stagger_mult: float = Field(default=1, gt=0, le=1)
    #: TNT beside its path at the start; "barrels" drops this many more, up to max_barrels at a time.
    barrels: int = Field(default=0, ge=0, le=10)
    more_barrels: int = Field(default=0, ge=0)
    max_barrels: int = Field(default=0, ge=0)
    #: When it loses stones the ones behind close up, so it gets shorter: they slide this many px forward
    #: for every px it travels.
    close_up: float = Field(gt=0)
    #: Rocks it swallows when it meets them (mineral ids). Each one makes it a stone longer, up to its full length.
    eats: list[str] = Field(min_length=1)
    #: Such rocks on its path at the start; "rocks" drops this many more ahead of it, up to max_rocks at a time.
    rocks: int = Field(default=0, ge=0, le=4)
    more_rocks: int = Field(default=0, ge=0)
    max_rocks: int = Field(default=0, ge=0)


class BurglarSpec(BaseModel):
    """What makes a boss a burglar: he runs from burrow to burrow and steals nuggets. His armour is the
    loot in his sack; hits knock it out, and stealing fills it up again."""

    #: World px per second on the run.
    speed: float = Field(gt=0)
    #: ... with his sack empty (out of breath), and right after a hit (in a panic).
    tired_mult: float = Field(gt=0, le=1)
    flee_mult: float = Field(ge=1)
    #: He looks out of his burrow this long before he runs, and stops this long to stuff a nugget in his sack.
    peek_seconds: float = Field(gt=0)
    stuff_seconds: float = Field(gt=0)
    #: Loot in his sack at the start (mineral ids), and the most he can carry.
    sack: list[str] = Field(min_length=1)
    sack_max: int = Field(ge=1)
    #: Loot that falls out when the hook hits him, and when a blast does.
    hook_spills: int = Field(ge=1)
    blast_spills: int = Field(ge=1)
    #: Nuggets lying around at the start (mineral ids).
    nuggets: list[str] = Field(default_factory=list)
    #: TNT at the start; every `barrel_every` heists another one drops, up to max_barrels at a time.
    barrels: int = Field(default=0, ge=0, le=5)
    barrel_every: int = Field(default=1, ge=1)
    max_barrels: int = Field(default=0, ge=0)


class BoneSlot(BaseModel):
    """Where one bone sits on a fossil: measured from its hip while it faces right (world px)."""

    id: str
    part: Literal["tail", "rib", "leg", "arm", "jaw"]
    #: Mineral id of the bone that belongs here.
    bone: str
    x: float
    y: float
    #: How the frontend shows it: turned this far (radians), and this much bigger or smaller.
    turn: float = 0
    scale: float = Field(default=1, gt=0)


class FossilForm(BaseModel):
    """What a fossil turns into once only these parts of it are left: its skull and those bones make a new creature,
    and from then on a hook can take the skull. (Its jaw stays with the skull, and counts for nothing.)

    - "frog" leaps from spot to spot and sits still in between.
    - "crab" scuttles along the ground in short bursts, without turning around.
    - "dragon" winds through the field, its tail following its skull.
    """

    kind: Literal["frog", "dragon", "crab"]
    parts: list[Literal["tail", "rib", "leg", "arm"]] = Field(min_length=1)
    #: Where each of its bones sits (BoneSlot.id): from its skull while it faces right (world px). A dragon's follow
    #: its skull along its path: this far behind it, and the second number means nothing.
    seats: dict[str, tuple[float, float]] = Field(min_length=1)
    #: World px per second (a leap: measured along the ground). It gets slower with every bone it still loses, down to
    #: `slowest` times that with its last one; without any it stays where it is.
    speed: float = Field(gt=0)
    slowest: float = Field(gt=0, le=1)
    #: How long it stays at every stop (seconds).
    rest_seconds: float = Field(gt=0)
    #: Frog and crab: its skull stops at this height, between these (world px), this far apart.
    height: float = 0
    between: tuple[float, float] = (0, 0)
    hop: tuple[float, float] = (0, 0)
    #: Frog: how high it leaps, as a share of the distance.
    leap: float = Field(default=0, ge=0, le=1)
    #: Dragon: it chases its treasure, this far ahead of it, and doesn't stop. When a hook takes that away it's lost
    #: for `lost_seconds`, and then stops to look for it every `stride` px. (The others drop their treasure.)
    treasure_ahead: float = Field(default=0, ge=0)
    lost_seconds: float = Field(default=0, ge=0)
    stride: float = Field(default=0, ge=0)
    #: What it does, in turn, instead of the boss's `actions`. "pinch": its arm stays open like jaws do for a bite, and
    #: gets hold of a rope this near.
    actions: list[Literal["stomp", "bite", "pinch", "barrels"]] = Field(min_length=1)
    pinch_reach: float = Field(default=0, ge=0)


class FossilSpec(BaseModel):
    """What makes a boss a fossil: a skeleton that walks up and down the field. Its armour is its own bones;
    what a blast shakes off it puts back on, what the hook reels in is gone for good."""

    #: World px per second while it walks, and with one leg.
    speed: float = Field(gt=0)
    limp_mult: float = Field(gt=0, le=1)
    #: It walks this far (px), then stands still and sniffs for this long (seconds).
    stride: float = Field(gt=0)
    rest_seconds: float = Field(gt=0)
    #: Its hip stays between these (world x) at this height (world y); without legs it sits this much lower.
    left: float
    right: float
    hip_y: float
    sit_drop: float = Field(ge=0)
    #: Its bones. Tail bones are listed from the hip out: when one goes the rest close up.
    bones: list[BoneSlot] = Field(min_length=1)
    #: What it can turn into. Its bones come in as many groups, and once only one of them is left it changes. (Empty: a
    #: fight saved before there were any; there it falls apart with `expose_at` bones left.)
    forms: list[FossilForm] = Field(default_factory=list)
    #: Where its skull (the heart) sits.
    skull: tuple[float, float]
    #: Something valuable inside its ribs (a mineral id): can be taken once this many ribs or fewer are on.
    treasure: str
    treasure_at: tuple[float, float]
    treasure_ribs: int = Field(ge=0)
    #: Loose bones within this distance (sideways) it pulls back on while it rests.
    rebuild_reach: float = Field(gt=0)
    #: A blast shakes loose one bone for every this many px of its radius, and at least one: a TNT barrel
    #: takes off a whole armful, Blasting Cap's little pop a single bone.
    blast_per_bone: float = Field(gt=0)
    #: TNT on its ground at the start; "barrels" drops this many more, up to max_barrels at a time.
    barrels: int = Field(default=0, ge=0, le=6)
    more_barrels: int = Field(default=0, ge=0)
    max_barrels: int = Field(default=0, ge=0)
    #: The hook has to tear a bone off: it takes this long per unit of weight, divided by the hook's strength.
    #: (Bones that already lie on the ground come along right away.)
    tear_seconds: float = Field(default=0, ge=0)
    #: It roars this long before a sweep, a bite or a stomp.
    warning_seconds: float = Field(gt=0)
    #: "sweep": its tail knocks back a hook on its way out within this distance of the tail.
    sweep_reach: float = Field(ge=0)
    #: "bite": its jaws stay open for `bite_patience` seconds, and a rope that comes within reach of its mouth
    #: (it can lift and duck its head) is held for `bite_seconds`.
    bite_reach: float = Field(ge=0)
    bite_patience: float = Field(ge=0)
    bite_seconds: float = Field(ge=0)


class BeltSpec(BaseModel):
    """What makes a boss a furnace: a conveyor belt feeds it. Its armour is the row of pieces on the belt; three or
    more alike that touch burst."""

    #: What's on the belt (mineral ids), and which of them is coal: it goes up in flames, and takes the piece on
    #: either side with it.
    loads: list[str] = Field(min_length=2)
    coal: str
    #: Pieces on it at the start, and the most there can be. Neighbours are `spacing` px apart.
    pieces: int = Field(ge=4, le=40)
    max_pieces: int = Field(ge=4, le=40)
    spacing: float = Field(gt=0)
    #: Where the middle of a piece goes (world px): out of the pit along the lower stretch, through a tunnel (this
    #: many px of belt, out of sight), and along the upper stretch to the furnace. Half the time all of it is mirrored.
    lower: tuple[tuple[float, float], tuple[float, float]]
    tunnel: float = Field(gt=0)
    upper: tuple[tuple[float, float], tuple[float, float]]
    #: Where the heart sits, inside the furnace.
    furnace: tuple[float, float]
    #: How far the front piece still has to go at the start (px).
    lead: float = Field(ge=0)
    #: World px per second; "lever": this much faster for this long.
    speed: float = Field(gt=0)
    hurry_mult: float = Field(ge=1)
    hurry_seconds: float = Field(gt=0)
    #: Pieces behind a gap roll up at this speed (px per second), and so do new ones out of the pit.
    roll_speed: float = Field(gt=0)
    #: Bursting rock jams the belt for this long (seconds).
    jam_seconds: float = Field(ge=0)
    #: Every piece that reaches the furnace brings this many new ones.
    refill: int = Field(ge=0, le=5)
    #: TNT at the start; "barrels" drops this many more, up to max_barrels at a time.
    barrels: int = Field(default=0, ge=0, le=3)
    more_barrels: int = Field(default=0, ge=0)
    max_barrels: int = Field(default=0, ge=0)
    #: "throw": he stops coughing up cinders (`throw_rocks`) while this many lie around.
    max_cinders: int = Field(default=0, ge=0)


class Boss(BaseModel):
    """A boss built from field items: armour that has to go before its heart can be taken.

    Usually the armour is rocks in rings around the heart. With `snake`, the heart is the snake's head and
    the armour follows it in a row (`layers` from the neck to the tail). With `burglar`, the heart is a
    goblin and the armour is the loot in his sack (no `layers`). With `fossil`, the heart is the skull of
    a skeleton and the armour is its bones (no `layers`). With `belt`, the heart is the core of a furnace and the
    armour is what a conveyor belt feeds it (no `layers`).
    """

    id: str
    name: str
    #: One line shown when the level starts.
    blurb: str
    status: Literal["live", "planned"] = "live"
    #: Levels this boss replaces the normal field on.
    levels: list[int] = Field(min_length=1)
    #: Mineral id of the heart.
    heart: str
    #: The armour, outermost layer first. Outer layers are cover: the hook has to get past them.
    layers: list[PlateLayer] = Field(default_factory=list)
    #: The heart can be lifted once this many plates or fewer are left (rings: on the innermost layer;
    #: snakes: on the whole body; burglars: nuggets in the sack; belts: pieces on it). Fossils have `forms` instead.
    expose_at: int = Field(ge=0)
    snake: SnakeSpec | None = None
    burglar: BurglarSpec | None = None
    fossil: FossilSpec | None = None
    belt: BeltSpec | None = None
    #: Share of the level's normal field value that stays around the boss (0: the field is the boss's alone).
    field_share: float = Field(ge=0, le=1)
    #: Share of the field's rocks that stay (so rocky themes don't bury the boss).
    rock_share: float = Field(default=1, ge=0, le=1)
    #: Normal items within this distance of the boss are cleared away.
    keep_clear: float = Field(ge=0)
    #: TNT barrels placed beside the boss (a blast strips several plates).
    tnt_nearby: int = Field(default=0, ge=0, le=2)
    #: Seconds between attacks (burglars: in hiding between heists), and the attacks in order (repeating).
    action_every: float = Field(gt=0)
    actions: list[BossAction] = Field(min_length=1)
    #: "throw": rocks it hurls into the field (mineral ids, one of each).
    throw_rocks: list[str] = Field(default_factory=list)
    #: "slam": small gold nuggets it shakes loose.
    slam_nuggets: int = Field(default=0, ge=0)
    #: "regrow": plates it grows back while the heart is still covered.
    regrow_plates: int = Field(default=0, ge=0)
    notes: str = ""

    @model_validator(mode="after")
    def check(self) -> "Boss":
        if self.burglar:
            if self.snake or self.layers:
                raise ValueError("a burglar's armour is his sack, not plates")
            if set(self.actions) != {"heist"}:
                raise ValueError("burglars only go on heists")
            if self.expose_at >= len(self.burglar.sack) or len(self.burglar.sack) > self.burglar.sack_max:
                raise ValueError("the sack must hold more than expose_at and at most sack_max")
            return self
        if self.fossil:
            if self.snake or self.layers:
                raise ValueError("a fossil's armour is its bones, not plates")
            if not set(self.actions) <= {"stomp", "sweep", "bite", "barrels"}:
                raise ValueError("fossils only stomp, sweep, bite and shake TNT loose")
            ids = [slot.id for slot in self.fossil.bones]
            if len(set(ids)) < len(ids):
                raise ValueError("every bone needs its own place")
            if self.fossil.left >= self.fossil.right:
                raise ValueError("a fossil needs room to walk")
            self._check_forms(self.fossil)
            return self
        if self.belt:
            if self.snake or self.layers:
                raise ValueError("a furnace's armour is what's on its belt, not plates")
            if not set(self.actions) <= {"lever", "throw", "barrels"}:
                raise ValueError("furnaces only pull the lever, cough up cinders and shake TNT loose")
            if not self.expose_at < self.belt.pieces <= self.belt.max_pieces:
                raise ValueError("the belt must hold more than expose_at and at most max_pieces")
            if self.belt.coal not in self.belt.loads:
                raise ValueError("the coal must be one of the loads")
            return self
        if not self.layers:
            raise ValueError("a boss needs armour")
        if "heist" in self.actions:
            raise ValueError("only burglars go on heists")
        if {"stomp", "sweep", "bite"} & set(self.actions):
            raise ValueError("only fossils stomp, sweep and bite")
        if "lever" in self.actions:
            raise ValueError("only furnaces have a lever")
        if len({layer.plate for layer in self.layers}) < len(self.layers):
            raise ValueError("each layer needs its own kind of plate")
        if self.snake:
            if self.expose_at >= sum(layer.plates for layer in self.layers):
                raise ValueError("expose_at must be below the number of stones on the snake")
            if any(layer.spacing <= 0 for layer in self.layers):
                raise ValueError("a snake's layers need a spacing")
            if {"regrow", "slam"} & set(self.actions):
                raise ValueError("snakes don't slam, and only grow back by eating rocks")
            if set(self.snake.eats) & set(self.throw_rocks):
                raise ValueError("a snake can't spit the rocks it eats")  # they'd land where it never comes
            return self
        if {"barrels", "rocks", "dash"} & set(self.actions):
            raise ValueError("only snakes dash and drop things around their path")
        if self.expose_at >= self.layers[-1].plates:
            raise ValueError("expose_at must be below the number of plates on the innermost layer")
        radii = [layer.ring_radius for layer in self.layers]
        if min(radii) <= 0:
            raise ValueError("a ring needs a ring_radius")
        if any(outer <= inner for outer, inner in zip(radii, radii[1:])):
            raise ValueError("layers go from the outermost to the innermost ring")
        return self


    @staticmethod
    def _check_forms(fossil: FossilSpec) -> None:
        if len(fossil.forms) < 2:
            raise ValueError("a fossil needs something to turn into, whatever you pull off it")
        parts = [part for form in fossil.forms for part in form.parts]
        if len(set(parts)) < len(parts) or {slot.part for slot in fossil.bones} - {"jaw"} != set(parts):
            raise ValueError("every part of a fossil belongs to one of its forms")
        for form in fossil.forms:
            if set(form.seats) != {slot.id for slot in fossil.bones if slot.part in form.parts}:
                raise ValueError(f"a {form.kind} needs a seat for each of its bones")
            if form.kind != "dragon" and not 0 < form.hop[0] <= form.hop[1] <= (form.between[1] - form.between[0]) / 2:
                raise ValueError(f"a {form.kind} needs room to move")


class BossFile(BaseModel):
    notes: str = ""
    bosses: list[Boss]


class SnakeState(SnakeSpec):
    """A snake on the current level: the loop it slides along and how far it has come.

    The path is plain points at an even spacing, so the frontend only has to interpolate; both sides
    then agree on where the snake is from one number, `travelled`.
    """

    #: Closed loop: the last point joins up with the first.
    path: list[tuple[float, float]]
    #: Distance between neighbouring points.
    path_step: float
    #: How far the head has slid along the path (world px). The frontend moves the snake and says how
    #: far it has come whenever that matters for a rule (blasts, grabs, attacks).
    travelled: float = 0


class BurglarState(BurglarSpec):
    """A burglar on the current level."""

    #: What he's carrying now (nothing, once enough has been knocked out).
    sack: list[str]
    #: His burrows.
    holes: list[tuple[float, float]]
    #: The heist he's on: out of a burrow, to a stop (the nugget he's after), into another burrow.
    route: list[tuple[float, float]] = Field(min_length=3, max_length=3)
    #: The nugget he's after (item id). None: nothing, or a hit made him drop the idea.
    target: int | None = None
    #: How far along the route he is (px). The frontend runs him and says so whenever a rule needs it.
    travelled: float = 0
    #: He stays this many times as long at the stop of this heist (Loose Change: he counts every coin).
    linger: float = 1


class FormState(FossilForm):
    """What a fossil has turned into, and the way it goes. Where it is follows from one number: how far the fossil has
    travelled `since` it changed."""

    #: Closed loop: from every point to the next, and from the last one to the first. A frog and a crab stop at each
    #: of them, a dragon's are close together. The first one is where it changed.
    path: list[tuple[float, float]] = Field(min_length=2)
    since: float
    #: Which way it faced when it changed (1 = right). A crab goes on facing that way.
    facing: Literal[1, -1]


class FossilState(FossilSpec):
    """A fossil on the current level. It walks up and down between `left` and `right`: where it is and which
    way it faces follow from one number, `travelled`. Once it has changed, `form` says where it is."""

    #: Where on its beat it started: up to right - left it's walking right, after that back left.
    start: float
    #: How far it has walked (px). The frontend walks it and says so whenever a rule needs it.
    travelled: float = 0
    form: FormState | None = None


class BeltState(BeltSpec):
    """A furnace's belt on the current level."""

    #: Its corners (world px): pit, tunnel, out of the tunnel, furnace. The other way round when it's `mirrored`.
    path: list[tuple[float, float]] = Field(min_length=4, max_length=4)
    mirrored: bool = False
    #: How far along the belt a piece with nothing in front of it (`behind` 0) is (px). The frontend runs the belt and
    #: says how far it has come whenever a rule needs it.
    travelled: float = 0


class BossState(BaseModel):
    """The boss on the current level."""

    id: str
    name: str
    #: Where the heart is (rings: the plates stand around it; snakes, burglars: when last heard of;
    #: fossils: where the hip was; belts: in the furnace).
    x: float
    y: float
    heart: str
    #: The armour at the start of the level, outermost layer first.
    layers: list[PlateLayer]
    expose_at: int
    snake: SnakeState | None = None
    burglar: BurglarState | None = None
    fossil: FossilState | None = None
    belt: BeltState | None = None
    action_every: float
    #: Attacks so far this level.
    actions_done: int = 0
    #: Golem: how many attacks its left and right arm still sit out, with a pickaxe in the shoulder.
    arms_out: tuple[int, int] = (0, 0)
    defeated: bool = False

    @property
    def inner(self) -> PlateLayer:
        """The layer that covers the heart."""
        return self.layers[-1]

    @property
    def radius(self) -> float:
        """Distance of the outermost plates from the heart."""
        return self.layers[0].ring_radius
