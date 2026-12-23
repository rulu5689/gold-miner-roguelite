"""Boss levels (app/data/bosses.json) and a boss's state during a run."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

BossAction = Literal["throw", "slam", "regrow", "barrels", "rocks", "dash"]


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


class Boss(BaseModel):
    """A boss built from field items: armour (rocks) that has to go before its heart can be taken.

    Without `snake` the armour stands in rings around the heart; with it, the heart is the snake's head
    and the armour follows it in a row (`layers` from the neck to the tail).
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
    layers: list[PlateLayer] = Field(min_length=1)
    #: The heart can be lifted once this many plates or fewer are left (rings: on the innermost layer;
    #: snakes: on the whole body).
    expose_at: int = Field(ge=0)
    snake: SnakeSpec | None = None
    #: Share of the level's normal field value that stays around the boss (0: the field is the boss's alone).
    field_share: float = Field(ge=0, le=1)
    #: Share of the field's rocks that stay (so rocky themes don't bury the boss).
    rock_share: float = Field(default=1, ge=0, le=1)
    #: Normal items within this distance of the boss are cleared away.
    keep_clear: float = Field(ge=0)
    #: TNT barrels placed beside the boss (a blast strips several plates).
    tnt_nearby: int = Field(default=0, ge=0, le=2)
    #: Seconds between attacks, and the attacks in order (repeating).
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


class BossState(BaseModel):
    """The boss on the current level."""

    id: str
    name: str
    #: Where the heart is (rings: the plates stand around it; snakes: the head when last heard of).
    x: float
    y: float
    heart: str
    #: The armour at the start of the level, outermost layer first.
    layers: list[PlateLayer]
    expose_at: int
    snake: SnakeState | None = None
    action_every: float
    #: Attacks so far this level.
    actions_done: int = 0
    defeated: bool = False

    @property
    def inner(self) -> PlateLayer:
        """The layer that covers the heart."""
        return self.layers[-1]

    @property
    def radius(self) -> float:
        """Distance of the outermost plates from the heart."""
        return self.layers[0].ring_radius
