# Synergy design: making items talk to each other

The goal (inspired by roguelites like *The Binding of Isaac*): items shouldn't just add numbers, they
should **change a different part of the same throw**, so two ordinary items combine into something
nobody designed on purpose. This note explains the grammar behind the 50 synergy designs in register 1,
the best combos, and what to build first. The full list lives in [`enhancements.md`](enhancements.md).

## The grammar: six parts of a throw

| Part | Question it answers | Examples |
|---|---|---|
| **Trajectory** | How does the hook travel? | Boomerang Line, Forked Line, Serpentine Line, Pinball Claw, Orbiting Pebbles, Chain Hook, Phase Hook, Gravity Well |
| **Payload** | What happens the moment it grabs? | Blasting Cap, Frost Claw, Lodestone Core, Alchemist's Touch, Echo Grab, Static Charge, Prism Claw, Leech Line |
| **Trigger** | What happens when loot reaches you? | Coin Fountain, Greedy Gut, Hot Streak, Tithe Shrine, Crit Cascade, Jackpot Bell, Scrap Baron |
| **Familiar** | Who helps without being asked? | Prospector Bat, Rock Golem, Lucky Ferret, Mole Sapper, Firefly Swarm, Mimic Pup |
| **Field** | How is the level itself different? | Underground River, Gold Rain Totem, Seismograph, Crystal Garden, Snake Charmer |
| **Pact** | What would you give up for power? | Pact of Hunger, Glass, Shadows, the Deep, Ash (Echoes lost its price and is in the game) |

Plus **charms** (one-shot consumables from chests and pots: Reroll Die, Vault Key, Sand of Time,
Horseshoe, Strange Compass).

Because each part is separate, they stack: a **Serpentine** line (trajectory) with **Blasting Cap**
(payload) and **Coin Fountain** (trigger) is a sweeping wave that blows up rocks on every grab and
sprays nuggets back into the field.

## Three layers of "synergy"

1. **Emergent:** items from different parts just work together, with no special code.
   Example: Orbiting Pebbles + Lodestone Core + Featherweight means small gold sticks everywhere and
   weighs nothing.
2. **Named synergies** (57, in each item's `synergies`): specific pairs that do something extra and
   get a name when they trigger, like *Golden Shrapnel* (Blasting Cap + Midas Claw: blasted rocks leave
   gold dust) or *Round Trip* (Boomerang Line + Double Hook).
3. **Transformations** (6, in `transformations.json`): own 3 items of one family and you transform,
   with a new look and a big rule change.

| Transformation | Family | Effect | Status |
|---|---|---|---|
| Magnetron | magnet | Magnet also pulls medium gold and reaches further (up to 80 px) | live |
| Demolitionist | boom | Explosions 30% bigger; blasts that destroy a rock leave 2 nuggets | live |
| Beastmaster | beast | Creatures 50% slower and worth double; companions work twice as fast | live |
| Tycoon | greed | Every $1,000 in a level adds 2 s | live |
| Chronomancer | time | Time runs at half speed while reeling treasure | live |
| Wanderer | path | Trajectories already stack on one throw; adds a plain wall bounce that takes no aim | live |

Transformation effects are ordinary `effects` on the register 3 entry, added on top of everything
else once the run owns `needs` different members (upgrades or trinkets).

## Ten combos worth building toward

| Combo | Items | Why it's exciting |
|---|---|---|
| **Wyrm** | Pact of Hunger + Sandworm + Bore Drill | Two hook forms merged: a worm that tunnels through rock and never stops homing |
| **Golden Singularity** | Pact of Hunger + Black Hole + Midas Claw | Everything sucked in turns to gold |
| **Leviathan** | Pact of Hunger + Kraken + Sandworm | A tentacled worm that grabs everything in its path (and eats 30%) |
| **Arcade Mode** | Pinball Claw + Ricochet Hook | Rocks *and* walls bounce; every bounce adds +10% |
| **Event Horizon** | Forked Line + Black Hole | Two vacuum prongs clear whole pockets |
| **Golden Shrapnel** | Blasting Cap + Midas Claw | Every grab blows up nearby rocks into gold dust |
| **Cold Blooded** | Frost Claw + Snake Charmer | Snakes become a frozen, double-value crop |
| **Great Work** | Alchemist's Touch + Philosopher's Stone | Nuggets transmute into $2,000 diamonds |
| **Tentacle Jackpot** | Jackpot Bell + Kraken | 4-item hauls pay triple |
| **Wanderer** | any 3 trajectories | A forked, serpentine, ricocheting boomerang |

## Pacts are the spice

Pacts are rare (from level 3, 30% as often as a normal card) and get their own card style. Each one
breaks a core rule for a real cost: two hook forms at once (Pact of Hunger), rocks that cost money
(Pact of Glass), explosions that hit gold (Pact of Ash). They are where runs get memorable.

The first one in the game, the **Pact of Echoes** (4 cards instead of 3), has no price: its old one
(chosen upgrades slept through every third level) was hard to trace, so it would only have upset people.
Keep that in mind for the others: a player must see what a pact costs them at the moment it does.

## What to build first: shared mechanics

Most of the 50 designs reuse a handful of engine features. Building these unlocks many items at once:

| Engine feature | Items it unlocks |
|---|---|
| **Mid-level spawns** (backend creates items, like crystal shards already do) ✅ | Coin Fountain, Echo Grab, Gold Rain Totem, Crystal Garden, Mimic Pup, Demolitionist, Gold Rain (active) |
| **Composable trajectories** (the hook path as a stack of modifiers) ✅ | All 8 trajectories, Wanderer, Ricochet Hook |
| **Grab events** (`POST /game/runs/{id}/grab`) ✅ | Blasting Cap, Alchemist's Touch, Leech Line, Static Charge, Prism Claw, Frost Claw |
| **Familiar system** (small agents with a timer and a target) ✅ | Mole Companion, Mole Sapper, Pebble the Golem, Golden Goose, Beastmaster; still to come: the other familiars |
| **Item moves synced to the backend** ✅ (`engine/ground.py`) | Seismograph, Mole Sapper; still to come: Firefly Swarm, Treasure Sense, Excavator, Shockwave |
| **Charm slot** (one consumable, press C) | All 5 charms |
| **Transformation tracker** (count family members, apply a rule change) ✅ | All 6 transformations |

**Suggested order:**
1. ~~Grab events + mid-level spawns~~ (done: 19 payloads and triggers are live).
2. ~~Composable trajectories~~ (done: 7 trajectories; Forked Line still planned, Boomerang Line set aside after playtests).
3. ~~Transformations~~ (done: 5 live).
4. Familiars, then pacts.
5. Named synergies: *Mine Elevator*, *Snakeskin Boots*, *Most Wanted* and *Locksmith's Pet* are live (`"live": true`) and shown in the game; the others are still descriptions only.

The balance simulator measures trajectories and hook forms. Payloads, triggers and transformations
are economy rules it doesn't model yet; teaching it those is the next balance task.
