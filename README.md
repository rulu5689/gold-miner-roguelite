# One More Rock

A browser-based, single-player treasure-hooking game with roguelite upgrades: swing the claw, haul
up gold and gems, dodge rocks and TNT, and build a run out of upgrades and trinkets.

*One More Rock is a working title (one constant in `frontend/src/config.ts`, plus `index.html` and
the backend app name); check a name's availability before publishing. The repository and folder
keep their original name.*

**Status: playable.** Five bosses (levels 5, 10, 15, 20 and 25), 80 enhancements, 28 trinkets, 7 transformations, 49 achievements, and an ending.

## How to play

- The hook swings back and forth. Press **SPACE**, **↓** or **click/tap** to fire it.
- Grab gold, diamonds and golden chests for money. Rocks are worth little and heavy items reel in slowly.
- Hooking a **TNT barrel** blows it up and destroys the rocks around it (gold and gems are not affected).
- **Creatures** move along their tunnels: moles, diamond moles and golden scarabs are treasure you have to time (lead them!). **Snakes** bite: the hook comes back empty and you lose 4 seconds.
- Hooking a **crystal cluster** shatters it into 3 crystal shards that scatter nearby, clear of whatever else lies there; collect them one by one (or all at once with the Black Hole, Kraken or Double Hook).
- **Giant gold** and **boulders** are too heavy to lift until you have **Heavy Duty**.
- A level lasts until the clock runs out. Once you've reached the target you can **finish it early**: press **F** or the ▶❚❚ button next to pause, and say yes (the hook comes home first; until then, press again to change your mind). The time you skip pays nothing, and money above the target carries over, so staying is worth it when there's still gold around.
- After each level you pass, **choose 1 of 3 upgrades** (click a card). Upgrades stack. An **S** or **SS** you don't have yet is **offered only once** (its card says so): pass on it, and it's gone for the rest of the run, at the market too.
- After beating a **boss** there are no free cards: a market opens instead, with one mystery enhancement at a random price, take it or leave it ([details](#the-market-after-a-boss)).
- **Critical hits**: each item you bring back has a chance to be worth double. Rubies raise it (see Gems).
- **Gems help for the rest of the run**, each kind in its own way and up to a cap. When one comes in, the game says what it gave ("Critical hits +3%"), and the row of gems under the money shows what each kind adds up to. Point at one (or tap it) for its rule and its cap:

  | Gem | For the rest of the run | At most |
  |---|---|---|
  | Ruby | +3% critical hits each | +30% (10 rubies) |
  | Diamond, Diamond Mole | +2% reel speed each | +20% (10, both kinds together) |
  | Crystal shard | +1 px grab range for every 3 (one whole crystal) | +5 px (15 shards) |
  | King Rex's Warm Amber | +5% on everything | +5% |

- **Active enhancements** are the ones you use yourself: press **Q** or click the button in the bottom-right corner. Uses refill every level. **You can only have one:** another active takes its place, levels and all. The card warns you ("Replaces your Dynamite (level 2)") and you have to pick it twice.
- **Golden chests** have a 25% chance to hold a **trinket** instead of gold, and every trinket you hold (in use or in the bag) halves it: 25%, 12.5%, 6%, 3%. With the one every boss drops, a run collects about 4 by level 13 and 6 by level 20. The Mimic Pup's chests follow the same rule. Trinkets last for the rest of the run and never repeat. **Three work at once**; the rest wait in your bag, and you swap them between levels. **A run holds 10 at most** (`max_trinkets`): from then on chests only hold gold, and bosses, the Tithe Shrine and the Mimic Pup give no more either.

Money from an item = value × (1 + value bonus), then ×2 on a critical hit (×3 with Ruby Amulet), then ×2 again during Gold Rush, then minus whatever a hook form eats.

## One more rock (test version only)

When the clock runs out and the target is reached, the level isn't over: you can take your money, or go for one more rock. (The same when you finish a level early. Boss levels end with the boss.)

- **Every extra throw pays more**: x2, x3, x4 and so on. It goes into **the pot**, not to your money yet.
- **Every extra throw shakes the roof**, also one that catches nothing. The chance of a cave-in is 10% for the first, 20% for the second, 30% for the third and so on, up to 90%. A heavy load adds to it: 1 point for every unit of weight over 2, at most 20 points. The sign beside the miner says what the next throw pays and risks; on the way up it shows the risk with your load.
- **Cash out** (the button in place of the clock, or `F`) whenever the hook is home, and the pot is yours.
- **Cave-in**: the pot and what's on the hook are gone. Everything you had before, the level and the run are safe.

If the hook is still out when the clock stops, that throw is the first extra one. With the Old Camera the photo finish comes first, safe and at the normal price. Items go on working, and their money goes into the pot as well, at the price of the last throw. More time is no use any more, Gold Rain and Golden Soil rest, and the familiars finish what they're doing. If the page is closed in the middle, the run continues there, with the same pot and the same roof.

The numbers are in `backend/app/data/cave_in.json`, the rules in `backend/app/engine/cave_in.py` (whether the roof holds is decided there, from the run's seed), the screen in `frontend/src/game/oneMoreRock.ts`, `components/roof.ts` and `ui/potSigns.ts`. The version for players doesn't have it yet (`IS_DEV` in `GameScene.ts`).

What it's worth, measured with the money simulator (400 levels at 7, 9, 12 and 16, typical builds, levels where the target was reached):

| Stop after | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| The roof holds | 89% | 69% | 47% | 28% | 13% | 5% |
| Money of the level, on average | +5% | +11% | **+14%** | +13% | +8% | +4% |

So about three extra throws is best on average, and it's close enough between two and four that what's left in the ground and what's already in the pot should decide.

## Upgrades

After each level you pick 1 of 3 (1 of 4 with the Pact of Echoes) from all **live** enhancements in register 1, passive and active. Only after a boss you don't: there you can buy one at the [market](#the-market-after-a-boss).

**Passive**

| Upgrade | Effect per level | Max |
|---|---|---|
| Quick Reel | Reel speed +25% | 5 |
| Magnetic Hook | Small gold within 65 px of the hook sticks to it, 1 item a throw per level (reach stops at 80 px); the hook keeps going to what you aimed at | 3 |
| Heavy Duty | Can lift extra-heavy items; heavy loads slow you less | 1 |
| Double Hook | After grabbing a small item the hook keeps going and can grab one more small item; a bigger item stops it | 1 |
| Precision | Hook shoots 5% slower, but grabs from 14 px further | 3 |
| Lucky Strike | Critical hit chance +10% | 3 |
| Overtime | Every level lasts 5 seconds longer | 3 |
| Midas Touch | All items worth 10% more | 3 |
| Steady Hands | The hook swings 15% slower through the middle, where it rushes past everything. That costs no time: the swing makes up for it at the ends, where it dawdles anyway | 2 |
| Lead Line | While you aim, a dotted line shows where the throw will go: curves, wall bounces, homing and Gravity Well's pull included | 1 |
| Demolition Expert | Explosions are 25% bigger, and every rock they destroy pays its value | 1 |
| Rush Hour | In the last 10 seconds of a level, everything you bring back is worth 50% more | 1 |
| Buzzer Beater | Everything you bring back in the last 10 seconds of a level pays double, on top of critical hits and Rush Hour. A shot clock comes up next to the winch, and a horn sounds for every haul that beats it. A bounty or another bonus isn't doubled | 1 |
| Interest | At the end of every level you pass, 5% interest on your money (on up to $8,000) | 2 |
| Snake Charmer | Snakes don't bite: hook them and sell them for $80 | 1 |
| Momentum | Every throw that brings something back makes the reel 10% faster, up to twice as fast; rocks count, and a throw with several items counts once. An empty hook starts it over (a snake bite too), but a throw that set off TNT, broke something or hit the burglar doesn't. Every level starts from zero | 1 |
| Safety Net | With nothing on it, the hook springs back three times as fast (misses, snake bites, barrels, rocks too heavy to lift) | 1 |
| Deep Diver | Everything from the bottom third of the ground (below the dashed line) is worth 30% more | 1 |
| Sandstone | Rocks are 25% smaller and half as heavy, and still worth the same. What a boss is made of gets lighter too, but not smaller | 1 |
| Pact of Echoes | After every level you choose from 4 enhancements instead of 3. The three you would have had are still among them | 1 |

**Active** (uses per level = uses × levels owned; you carry one at a time, and at most one of the cards after a level is an active)

| Active | Effect | Uses | Max | When |
|---|---|---|---|---|
| Dynamite | Blow up what the hook is carrying; reel back at full speed | 1 | 3 | While reeling something in |
| Time Freeze | +10 seconds | 1 | 1 | Any time |
| Turbo Reel | Reel speed ×2 for 5 seconds | 2 | 2 | Any time |
| Gold Rush | The next 3 items you bring back are worth double | 1 | 1 | Any time |
| Smelter | The rocks on your hook turn into gold of the same weight | 2 | 2 | With a rock on the hook |
| Pickaxe Throw | Throws your pickaxe where the hook points: it smashes the first rock it hits and knocks a small nugget loose | 2 | 2 | While the hook swings |
| Thunderbolt | Lightning shoots out where the hook points: rocks in its way burst, and the first treasure it reaches flies straight up to you (see [Lightning](#lightning)) | 1 | 2 | While the hook swings |
| Detonator | Explosion at the hook tip destroys rocks within 100 px (including a rock on the hook) | 1 | 2 | While the hook is out |
| Special Delivery | Three powder kegs land next to the biggest rocks. The hook flies straight through them and their blast (110 px), and every rock they break leaves gold: the bigger the rock, the more. In a boss fight two land beside the boss | 1 | 2 | Any time (not without rocks) |
| Seismograph | An earthquake: treasure rises 120 px toward the surface and rocks sink 60 px, as far as there's room. In a boss fight nothing moves; the boss can't find its feet for 5 seconds | 1 | 2 | Any time |
| Lucky Dip | One random thing out of the ground, a rock as likely as a diamond. It gets dark, a light jumps from one thing to the next, and the one it stops at flies up to you, however heavy it is; the clock and everything else wait meanwhile. TNT goes off and crystals shatter where they lie, and a snake is thrown away (Snake Charmer: sold). In a boss fight the boss's stones and TNT are in the draw, the boss itself isn't | 1 | 1 | Any time |
| Handbrake | The swing slows to a crawl (a quarter of its speed) until you throw, however long you take | 2 | 2 | While the hook swings |
| Harpoon Gun | Loads a harpoon and stops the swing: aim with the mouse and click, slide a finger and let go, or use ← → and SPACE. It flies twice as fast as the hook and dead straight, passes through rocks, barrels and snakes, and lifts what the hook lifts. A line of dots ends at what it would hit (a red sight: too heavy). It stays loaded until you shoot, but the clock keeps running. In a boss fight it catches the boss's plates and TNT, like the Phase Hook | 2 | 1 | While the hook swings |

**Hook forms** (passives that transform the hook; one per run, and most of them graded SS or S, so they are rare; see [Grades](#grades))

| Form | Upside | Drawback | From level |
|---|---|---|---|
| Sandworm | Shoots 2.5× faster, reels 1.5× faster, bends toward treasure ahead of it | Squirms while you aim; eats 12% of every haul, and 1 throw in 10 it swallows the lot | 3 |
| Black Hole | Sucks in every liftable item within 18 px (creatures too) and carries up to 3 of any size | Rocks get sucked in too; shoots 45% slower, reels 20% slower | 4 |
| Bore Drill | Shreds every rock it touches (boulders too) and keeps going | Shredded rocks earn nothing | 3 |
| Kraken Tentacle | Grabs everything in its path, up to 2 items of any size; once a throw lashes out to snatch a small item up to 12 px from the tip | Squirms while you aim; shoots 25% slower, reels 30% slower; rocks in the path get grabbed too | 3 |
| Midas Claw | Grabbed rocks turn to gold: they pay $24 per unit of weight (small $72, large $216, boulder $480) | Critical hits are disabled for the run (crit upgrades stop being offered) | 4 |
| Phoenix | Burns straight through rocks and melts them into gold for later throws: a small rock into small gold ($50), a large one into medium gold ($150), a boulder into large gold ($400). The gold is too hot to take until the hook is home | Reels 15% slower | 4 |

The Black Hole never pulls TNT barrels. If it hits one directly, the barrel explodes but the hook keeps the rest of its load (rocks on the hook can be blown up).

Double Hook adds +1 capacity to the Black Hole and the Kraken.

**Trajectories** (they change how the hook travels, and they all stack on the same throw)

| Trajectory | How it flies | From level |
|---|---|---|
| Serpentine Line | Weaves in a wave about 90 px wide, 25% faster to make up for the longer path, and snaps at treasure on the line you aimed along; reels straight home. Almost straight in boss fights, so it can thread a hole in the armour | 1 |
| Ricochet Hook | Bounces off the side and bottom walls once | 2 |
| Pinball Claw | Bounces off TNT barrels (and sets them off) and snakes, up to 3 bounces; rocks are grabbed as usual | 3 |
| Gravity Well | Bends gently toward the heaviest liftable treasure within 150 px; strength +1.5 | 1 |
| Chain Hook | After a grab, a 20% chance to leap to the nearest item within 90 px and grab it too. Does nothing with a Black Hole, so it isn't offered once you have one | 1 |
| Orbiting Pebbles | 3 pebbles circle the hook, 34 px out (with a magnet, just past its reach). When one of them touches a small item beside the path (gold, gem, pot or creature), it cracks and the item takes its place in the ring: an extra, 1 a throw. What the hook is about to hit is left to the hook | 1 |
| Phase Hook | Passes through rocks, barrels and snakes (but catches a boss's plates and TNT); shoots 10% slower | 4 |

After a bounce the hook snaps toward the nearest treasure ahead, so bank shots find gold (only Wanderer's extra bounce takes no aim). **Lead Line** (a separate upgrade) draws the path while you aim; it helps most with the hooks that don't fly straight. It shows where the hook would go if nothing stopped it, so rocks in the way, Pinball bounces and Chain Hook leaps aren't drawn. Forked Line (two tips at once) is still planned, and Boomerang Line is set aside: it was hard to tell which way it would curl, and it couldn't reach some of the ground.

**Payloads** (something extra happens when the hook grabs an item)

| Payload | What happens |
|---|---|
| Blasting Cap | Every grab sets off a 45 px blast that destroys rocks around the grabbed item |
| Alchemist's Touch | A gamble on every gold nugget you grab: 15% become a gem worth 3×, and an equal 15% turn to stone, worth a rock of the same weight (stone counts as a rock: it breaks Hot Streak, feeds Scrap Baron and Mimic Pup) |
| Echo Grab | Grabbing something precious (a gem, a chest, or a find worth $500 or more) has a 25% chance to leave a copy in the same spot |
| Leech Line | Every treasure grabbed adds 0.6 s to the clock (max 2) |
| Static Charge | Every 5th grab fires lightning that pulls the nearest treasure onto the hook |
| Gem Spark | Grabbing a gem sends lightning to the nearest other gem within 110 px, and it comes along (1 a throw) |
| Prism Claw | Grabbing a gem makes the 3 nearest gold nuggets worth +50% |
| Lodestone Core | On the way back, the carried item pulls one small nugget within 30 px onto itself |

**Triggers** (something happens when you bring items back)

| Trigger | What happens |
|---|---|
| Coin Fountain | Every 5th haul sprays 5 small nuggets back into the field near the surface |
| Greedy Gut | Every haul worth $400+ adds +1% to all values for the rest of the run (up to +25%) |
| Hot Streak | 3 treasure hauls in a row: the next throw reels 3× faster (a rock resets the streak) |
| Tithe Shrine | 10% of every haul goes to a shrine; at the end of a level with $500+ saved, it buys you a random trinket |
| Crit Cascade | A critical hit gives your active one more use |
| Knockout Coin | Hauls worth $300+ knock the rock nearest the winch out of the field |
| Jackpot Bell | A throw that brings back 3+ items pays 50% more for every item in it |
| Mixed Bag | Three different kinds of things in a row (gold, gems, rocks, chests, pots, creatures) pay an extra $150. A kind that's in the bag already starts it over, from the first thing after it |
| Gambler's Coin | A coin is flipped for everything you bring back: heads pays 50% more, tails 30% less |
| Scrap Baron | Every 5 rocks you bring back pay $250 and add +1% to all values |
| Family Heirloom | Every level you finish without using an active adds +5% to all values (up to +30%) |
| Gold Rain Totem | Every 20 s, 2 nuggets fall into the field (3 showers per level) |
| Golden Soil | Every 12 s the small nugget nearest the surface grows one size, and goes on growing until you bring it home: $50, $150, $400. It glows, and a ring around it shows how far it is. One without room to grow is passed over, so nothing ends up on top of anything else; nothing grows in boss fights |
| Crystal Garden | Collecting a crystal's last shard grows a new crystal somewhere else (once per crystal) |
| Mimic Pup | Every 3 rocks you bring back, it coughs up a golden chest roll (trinket or $100–700; with a Skeleton Key $150–1,050, and that even when there's a trinket too) |
| Bounty Board | Every level a poster hangs over one treasure: bring it back for $300 extra (twice as much with 2) |
| Lucky Seven | Every 7th item you bring back pays triple, and so does every bonus that comes with it (bounty, golden egg, Mixed Bag, Scrap Baron, the Mimic Pup's gold). The count goes on from level to level |
| Treasure Map | A heavy Golden Idol lies buried near the bottom of every level, worth a quarter of that level's quota. Only its outline shows through the dirt, and it glints every few seconds |
| Dynamo | Reeling in 80 weight (a small nugget is 1, a large rock 9) fills it; then your next grab sends lightning down the rope that pulls in the most valuable treasure within 200 px (none there: it waits) |
| Hourglass Sand | Every rock you bring back adds 1.5 s to the clock (3 s with 2) |

**Companions** (they work on their own, most of them one job every 10 s; `frontend/src/components/companions.ts` plays them, `POST /game/runs/{id}/companion` settles what a job is worth)

| Companion | What it does |
|---|---|
| Mole Companion | Fetches the nearest small nugget |
| Mole Sapper | Every 8 s it digs out the most valuable treasure the hook can lift and pushes it 120 px straight toward the winch, past a rock if one is in the way. Once a treasure lies close (230 px), it goes on to the next. Not in boss fights |
| Pebble the Golem | Walks the surface and stomps the rock nearest to it to pieces, leaving a small nugget (off King Rex only bones of a group you have started on) |
| Golden Goose (trinket) | Lays a golden egg worth $200 for every 10 items you bring back |
| Mimic Pup | Snaps up the rocks you bring back (see above) |
| Magpie | When the hook comes back with nothing, it fetches the small nugget nearest to where you missed |
| Pack Mule | Pulls along at the winch: the first 3 heavy loads (over 5 weight) of every level come up at full speed |
| Storm Cloud | Drifts over the mine; every 20 s it turns dark, waits until the hook is out, and its lightning pulls the first treasure below it onto the hook |

<a id="lightning"></a>
**Lightning** always *pulls*: whatever it strikes flies onto the hook, crackling, and is paid with the rest of the throw (Thunderbolt's catch goes straight up to the winch). It takes gold, gems, chests, pots and creatures that your hook can lift, never rocks. All lightning together pulls in at most 3 items a throw, so a whole storm brings back 4, like a full Magnetron; a cloud or a Static Charge with no room left waits for the next throw. The frontend picks what gets struck (`frontend/src/game/lightning.ts`; the bolts are drawn by `components/storm.ts`), the backend counts what the Dynamo has stored and checks Thunderbolts.

**One more item per pick:** whatever an enhancement, trinket or transformation does, each pick adds **at most 1 item to a throw**. A plain hook brings back 1; the Kraken, the Black Hole, Double Hook, Chain Hook, each level of Magnetic Hook, Orbiting Pebbles, Lodestone Core, Magnet Ring, every kind of lightning and Superconductor each make it 1 more. The one exception is the Black Hole: it brings 2 more, because it shoots and reels so slowly. So big hauls come from building toward them, and no single pick takes over the game. The register check rejects entries that break this (`Effects.extra_items`; exceptions are listed in `services/content.py`).

**Magnet limits:** however many magnet sources you stack, the pull reaches at most 80 px, and magnets, pebbles and the lodestone together stick at most 3 items to the hook per throw (magnets can't use the pebbles' one, except in a Magnetron), so a full Magnetron build brings back 4 (one more with another pick, such as Double Hook). (Before these limits, a late Magnetron build swept a 430 px band and took a quarter of the field in one throw.)

**Transformations** (own 3 different items of a family and you transform; trinkets count while they are in a slot; the upgrade cards show your progress, e.g. "Magnetron 2 → 3/3")

| Transformation | Family members (any 3) | Effect |
|---|---|---|
| Magnetron | Magnetic Hook, Lodestone Core, Orbiting Pebbles, Magnet Ring (trinket), ... | The magnet pulls medium gold too, not just small (never gems, chests, pots, creatures or rocks) and reaches further (up to 80 px) |
| Demolitionist | Dynamite, Detonator, Blasting Cap, Special Delivery, ... | Explosions are 30% bigger; every blast that destroys a rock leaves 2 nuggets behind |
| Beastmaster | Mole Companion, Mole Sapper, Pebble the Golem, Snake Charmer, Mimic Pup, Magpie, Pack Mule, Beast Whistle (trinket), Golden Goose (trinket), ... | Creatures move 50% slower and are worth double, and companions work twice as fast (the magpie fetches two nuggets, the mule pulls twice as many loads) |
| Tycoon | Midas Touch, Greedy Gut, Tithe Shrine, Coin Fountain, Gold Rush, Jackpot Bell, Scrap Baron, ... | Every $1,000 earned in a level adds 2 s to the clock |
| Chronomancer | Overtime, Time Freeze, Leech Line, Hourglass Sand, Old Camera, Miner's Watch, Hourglass of Ages, ... | Time runs at half speed while the hook is reeling in treasure (a boss's attack timer too) |
| Superconductor | Static Charge, Gem Spark, Storm Cloud, Dynamo, Thunderbolt, Storm in a Bottle (trinket) | Lightning leaps on to the nearest other treasure within 120 px and pulls it in too, once a throw |
| Wanderer | Any 3 trajectories | One plain wall bounce on every throw: off the wall like a ball and dead straight from there, without aiming at anything (trajectories already stack) |

Family lists are in register 3 (`backend/app/data/transformations.json`); members that are still planned count once they go live.

Apart from lightning, the balance simulator doesn't model payloads, triggers or transformations yet, so their numbers are design estimates, not measurements.

### Combos

Some pairs do something extra together. The card of one says so once you have the other ("Combo with your Deep Diver: ..."), and so do the trinket bar and the collection; the first time in a run that it works, its name pops up.

| Combo | Items | What it does |
|---|---|---|
| Mine Elevator | Deep Diver + Mole Sapper or Seismograph | Treasure lifted out of the deep keeps its 30% bonus. A blue light goes up with it, and from then on it twinkles blue, like everything in the deep. Worth 1-2% more money than the same two items without the combo (60 maps) |
| Snakeskin Boots | Snake Charmer + Snake Boots | Snakes sell for $160 instead of $80 |
| Most Wanted | Bounty Board + Treasure Map | The bounty is on the Golden Idol, and the poster gives away where it's buried: the dirt comes off at the start of the level |
| Bumper Crop | Golden Soil + Gold Rain Totem | Every gold rain waters the soil: a nugget grows at once, on top of the one every 12 seconds |
| Garden Sprinkler | Golden Soil + Coin Fountain | Every fountain waters the soil: the next nugget grows 6 seconds sooner |
| Last Shot | Buzzer Beater + Old Camera | What still comes home after time runs out pays double too |
| Locksmith's Pet | Mimic Pup + Skeleton Key | The pup's chests hold 50% more gold too, trinket or not |

These are the synergies marked `live` in `enhancements.json`; the others there are ideas and aren't shown in the game.

## Grades

Every enhancement and trinket has a grade for how much it helps a run: **SS**, **S**, **A** or **B**. The badge is on every card and on the Items screen (strongest first), and the grade alone decides how often an item turns up: the stronger, the rarer.

| Grade | Enhancements, strongest first | Chance per card | One or more among 3 cards |
|---|---|---|---|
| **SS** | Bore Drill, Phoenix, Black Hole, Phase Hook, Midas Claw, Gravity Well, Lead Line | 3.5% | 10% |
| **S** | Lucky Seven, Sandworm, Orbiting Pebbles, Storm Cloud, Precision, Mimic Pup, Ricochet Hook, Family Heirloom, Harpoon Gun, Hourglass Sand, Leech Line, Buzzer Beater, Mole Companion | 8.4% | 23% |
| **A** | Static Charge, Kraken Tentacle, Gambler's Coin, Greedy Gut, Sandstone, Smelter, Heavy Duty, Time Freeze, Gem Spark, Dynamo, Magnetic Hook, Chain Hook, Serpentine Line, Interest, Mixed Bag, Deep Diver, Double Hook, Thunderbolt, Lucky Strike, Gold Rush, Midas Touch, Quick Reel, Overtime, Scrap Baron, Momentum, Mole Sapper, Pack Mule, Alchemist's Touch | 35.1% | 73% |
| **B** | Pact of Echoes, Seismograph, Rush Hour, Golden Soil, Hot Streak, Safety Net, Special Delivery, Snake Charmer, Coin Fountain, Prism Claw, Treasure Map, Lodestone Core, Tithe Shrine, Handbrake, Steady Hands, Blasting Cap, Pickaxe Throw, Pebble the Golem, Turbo Reel, Magpie, Echo Grab, Bounty Board, Knockout Coin, Pinball Claw, Detonator, Demolition Expert, Crystal Garden, Gold Rain Totem, Crit Cascade, Jackpot Bell, Dynamite, Lucky Dip | 53% | 90% |

| Grade | Trinkets, strongest first | Chance per trinket |
|---|---|---|
| **SS** | Loaded Dice, Rock Hammer, Hourglass of Ages, Midas Crown, Storm in a Bottle | 1% |
| **S** | Titan Winch, Ruby Amulet, Golden Gloves | 4% |
| **A** | Magnet Ring, Smelling Salts, Skeleton Key, Insurance Policy, Iron Winch, Miner's Watch, Golden Goose, Miner's Lamp, Beast Whistle, Rubber Band | 21% |
| **B** | Snake Boots, Gem Pouch, Loose Change, Leather Gloves, Lucky Charm, Copper Coin, Dynamite Belt, Four-Leaf Clover, Old Camera, Blast Goggles | 74% |

**How an item is drawn** (`backend/app/engine/grades.py`): first the grade, with the odds above, then any item of that grade. The cards after a level and the shop after a boss use the same odds; trinkets have their own, because a good trinket should be a find. Which items you already own doesn't change the odds: buying up the weak ones doesn't make the strong ones likelier. Once one of the cards is an active, the others are not: you can only carry one, so a second one would be a wasted card (before, 8% of the choices had two or more, and 15% with Pact of Echoes' four cards). When there is nothing left of a grade (or nothing offered yet on this level), it's one from the grade below. The odds are in `backend/app/data/grades.json`, the grades in the two registers.

**How many strong ones you meet:** S and SS enhancements were cut by 30% (from 12% and 5% per card). Over levels 1-15, that is 36 cards and three shops, a run now sees 1.4 SS and 3.4 S on average (before: 1.9 and 4.9; 4,000 simulated runs). A quarter of the runs meet no SS at all by then, 3% no S.

**How the grades were set:** points = how much more money the item earns (%), plus up to 8 for easier aiming (steering, pulling, a wider grab, seeing where the throw goes; only 1 for Thunderbolt, which helps once a level, and for Orbiting Pebbles, which catch things by luck), plus up to 5 for help against bosses. SS from 24 points, S from 12.5, A from 7.5, the same scale for enhancements and trinkets.

- **Money** is measured with the balance simulator: one more level of the item on top of a typical set of enhancements, levels 4-13, 60 maps with a fairly steady hand (aim error 0.08 rad) and 60 with a shaky one (0.13); the grade uses the average, typically ±2 points. The 18 items that were close calls or needed a fairer comparison were measured on another 120 maps. Midas Claw is measured mostly in a build without critical hits, because few runs have any when it turns up (+35% without, +9% with).
- **The shaky hand shows what easier aiming is worth:** Black Hole +16% → +32%, Gravity Well +13% → +27%, Precision +5% → +18%, while pure money items stay where they are (Lucky Seven +28% both times).
- **Lucky Seven is S by decision**, although its +28% would make it SS: it's money only, no help with aiming or bosses, and getting the most out of it takes a good shot on the 7th item.
- **Judged by hand**, because the bot can't play them properly: Tithe Shrine, Dynamite Belt, Smelling Salts, Loose Change, Insurance Policy, and what the Handbrake is worth beyond two well-aimed throws. Family Heirloom, Greedy Gut, Scrap Baron and Lead Line rest on an assumed average effect. Transformations have no grade: you can't be offered one.
- **B doesn't mean bad:** Jackpot Bell, Crit Cascade and Demolition Expert earn next to nothing on their own and a lot in the right build, and Blasting Cap, Pickaxe Throw, Snake Boots and Loose Change are what you want against a certain boss.
- **Active items** don't work all the time like passive ones, and the grade reckons with that in three ways. The money is the average of a bot that uses them perfectly and one that plays like a person: it forgets a use in five, aims by eye, takes a second longer and doesn't always see the best target (where there's nothing to aim, the second one simply gets four fifths). Points for aiming and bosses only count for the throws or seconds they're used for. And 3 points come off, because an active takes the only slot. That moved the Harpoon Gun from SS to S (+27% played perfectly, +8% by the other bot); the Smelter (+16% / +13%), Time Freeze (+14% / +11%) and the Thunderbolt (+21% / +4%) from S to A; the Seismograph (+10% / +8%) from S to B, just below the line; and Special Delivery (+7% / +6%) from A to B. Gold Rush (+13% / +11%) stays an A.
- **Lucky Dip**, on 280 maps: one draw brings +6% on the level where it's used, two +10%, three +14%. It used to have one use for the whole run, which was worth less than 1% of a run's money, the least of all items; with one per level it's +6% and still a B. It gets better with a partner: a Dynamite Belt gives it a second draw in every level, and with Crit Cascade every critical hit gives another one.
- **Buzzer Beater** brings +15% (120 maps), twice as much as Rush Hour (+7%); both together +23%. With an Old Camera it's +22%, 4% more than the two apart. Only the last 3 seconds would bring +4%, only one haul per level +6 to 7%.
- **Gems** (`backend/app/data/gems.json`) help for the rest of the run, each kind up to a cap. By level 11 a run has met 14 rubies, 18 diamonds and Diamond Moles and 42 shards. A typical run that brings home half of them has +21% critical hits, +18% reel speed and +5 px of grab range there, and has reached every cap around level 14. What that's worth compared with a run that gets nothing from gems, on 112-160 maps per line: +13% money on levels 4-9 and +26% on levels 17-19. Before, only rubies did anything (+3% each, without a cap): +9% and +40%. So the other gems give a little more early on, and the cap keeps the last levels from getting too easy; over a whole run it comes to the same (+25% both ways). Diamonds and shards by themselves bring about +2% each, +3% at the cap: reel speed and grab range count for less the more of them you already have. The targets were set for a run without any gem bonus. (Lucky Strike at 5% a level instead of 10% would be a B, +4%.)
- **Sandstone** makes boss armor lighter too: the bot wins 66% instead of 53% with it (102 fights each against the golem, the snake and King Rex). That puts it on the line between A and S; it stays an A.
- **Golden Soil**, on 140 maps: a small nugget that grows only once brings +1% (you'd rather have thrown at a large one anyway), one that keeps growing (this one) +7%, and +14% if medium nuggets that were there from the start grew too. A Coin Fountain (+6% by itself) next to it makes +25%; with a full ring instead of half a ring for every fountain it was +32%, too much for two B items. A Gold Rain Totem (+2%) next to it makes +10%.
- **Special Delivery and the Seismograph** were measured on 160 maps, with a simple and a planning player. Kegs that end the throw like a TNT barrel earned nothing (+1%): the throw that sets one off is a throw without a catch. With the hook flying through them, and gold left behind, they bring about +7% (and +9% on top of a Demolitionist build). An earthquake of 80 px brings +4%, 100 px +8%, 120 px (this one) +11%; Time Freeze brings +14%.
- **Mole Sapper**, on 160 maps: pushing 80 px every 8 seconds brings +4%, 120 px (this one) +9%, and 80 px every 4 seconds would bring +13%.
- **Momentum** was measured on 160 maps: +10% a throw up to twice as fast (this one) brings +8.5%, +7% up to +70% about +5%. If TNT and crystals ended the streak too, it would be +6%.
- **Harpoon Gun**, on 28 maps with five levels each, two shots a level and about a second to aim each one: aiming alone brings +7%, a shot twice as fast that comes back at full speed +11%, one that passes through rocks +22%, one that does that twice as fast (this one) +23%.
- **Steady Hands**, on 84 maps with five levels each: a hook that simply swings slower *loses* money, because you wait longer for every shot (15% slower: -2%, 30% slower: -8%). Slowing it down only in the middle costs nothing and earns next to nothing by itself (level 1 +0.6%, level 2 +1.5%, ±1.5). It's there to make aiming easier: about 5 points, a B. There's no level 3, because 45% can't be done without making the whole swing longer, and that costs 3% again.
- **Pact of Echoes** brings no money itself: one more card to choose from is worth about 12% over a whole run if you take it at the start, and 4% if you take it late.
- **The ten newest at the time** (Safety Net, Mixed Bag, Gambler's Coin, Sandstone, Pack Mule, Handbrake, Magpie, Deep Diver, Skeleton Key, Insurance Policy) were measured on 240 maps, Sandstone and Pack Mule on 480. The Dynamite Belt went from A to B when only one active could be carried: it used to fill up all of them.
- **What changed:** before, almost everything was equally likely (an SS item came up on 11% of cards from level 4 on, and Rock Hammer was a common trinket). Taking the strongest of three cards every time, the upgrades of a whole run now add up to about 8% less.

After changing an item, measure it again (see [Balancing](#balancing)) and move its grade if it crosses a line.

## Trinkets

Live trinkets in register 2. Where they come from: golden chests, bosses, the Tithe Shrine and the Mimic Pup. How likely each one is depends on its [grade](#grades). Achievements unlock Golden Gloves, the Titan Winch and the Hourglass of Ages, and only King Rex drops the Midas Crown.

| Trinket | Grade | What it does |
|---|---|---|
| Loaded Dice | SS | Critical hit chance +10%, and critical hits pay x3 instead of x2 |
| Rock Hammer | SS | Rocks are worth three times as much |
| Hourglass of Ages | SS | Every level lasts 15 seconds longer |
| Midas Crown | SS | All items are worth 30% more |
| Storm in a Bottle | SS | Uncorked on the first throw of every level: lightning strikes the nearest gem and pulls it onto your hook |
| Titan Winch | S | Lift extra-heavy items, and heavy loads slow you much less |
| Ruby Amulet | S | Critical hits pay x3 instead of x2 |
| Golden Gloves | S | Reel speed +10%, all items worth 10% more |
| Magnet Ring | A | Small gold within 45 px of the hook is pulled in (1 item a throw) |
| Smelling Salts | A | Once a level, if time runs out before you've reached the goal, you get 8 more seconds |
| Skeleton Key | A | Golden chests (the Mimic Pup's too) hold 50% more gold, and you get it even when there's a trinket inside |
| Insurance Policy | A | If a level ends with you up to 25% of its quota short, it pays the difference and is used up (not on boss levels) |
| Iron Winch | A | Heavy loads slow you less |
| Miner's Watch | A | Every level lasts 5 seconds longer |
| Golden Goose | A | A goose waddles along the surface and lays a golden egg worth $200 for every 10 items you bring back |
| Miner's Lamp | A | Grab range +4 px |
| Beast Whistle | A | Creatures move 40% slower and are worth 50% more |
| Rubber Band | A | The hook shoots 12% faster |
| Snake Boots | B | Snake bites don't cost you any time |
| Gem Pouch | B | Gems are worth 25% more: diamonds, rubies, crystal shards, Diamond Moles |
| Loose Change | B | Start every level with $75 |
| Leather Gloves | B | Reel speed +5% |
| Lucky Charm | B | Critical hit chance +5% |
| Copper Coin | B | All items are worth 5% more |
| Dynamite Belt | B | Your active enhancement has 1 more use per level |
| Four-Leaf Clover | B | The first item you bring back every level is a critical hit |
| Old Camera | B | Photo finish: when time runs out, the ground freezes, and the hook and your companions still bring home what they're after |
| Blast Goggles | B | Explosions are 25% bigger |

**Slots:** you keep every trinket you find, but only **3 take effect** (`TRINKET_SLOTS` in `backend/app/schemas/run.py`). A new trinket goes into a free slot and works at once, or into your bag when all three are taken. Between levels, the upgrade screen (after a boss, the front of the market stall) shows the slots and the bag: click a trinket in the bag, then the one it should replace (or use ← → and Enter). The bag is sorted by grade, in even columns; when it's too full for names, it shows pictures only, and the name comes up when you point at one (on a phone, a tap opens its card). Only trinkets in use count toward transformations, and the upgrade cards update as you swap. The bag still counts for the Hoarder achievement, for drop chances and for never finding the same one twice.

Trinket and upgrade effects add up. Time bonuses apply from the next level; everything else applies as soon as the trinket is in a slot.

Upgrade data lives in register 1, `backend/app/data/enhancements.json` (see **Registers** below).

## Boss levels

Levels 5, 10, 15, 20 and 25 are boss levels. You pass one only by beating its boss, and beating the last one [wins the run](#the-ending).

**A boss is beaten the moment your hook has its heart** (or its head, the goblin, the skull). The clock stops, the boss falls apart, and the heart comes up at full speed to pay out; nothing can go wrong on the way. Before, it had to be home before time ran out. In 480 fights the bot won 304 instead of 292, so the fights are still about as hard, but none is lost any more with the heart on the rope.

### Level 5: the Rock Golem

It stands near the bottom of the field with two layers of rock plates around its glowing gold heart: 12 grey outer plates, then 8 copper inner ones.

- **Break through the outer layer:** the outer plates stand shoulder to shoulder, so no hook fits between them. They have no counter of their own: they're simply in the way, so open a hole where you need it.
- **Strip the inner layer:** 4 of the 8 inner plates have to go. All plates are rocks (weight 5), so hook them, blow them off with TNT, the Detonator or Blasting Cap, or drill through them with the Bore Drill. A TNT barrel stands beside the golem on purpose. Phase Hook, which passes through ordinary rocks and barrels, does catch plates and TNT in boss fights (otherwise it could never win).
- **The inner plates close ranks:** whenever one goes, the others slide together between the heart and the winch, so the next one is always in front of you. (They used to stay where they were, and the lower ones, behind the heart, could hardly be hooked.) A regrown one joins at the end of the row. Once the heart is exposed, those that are left drop behind it.
- **Take the heart:** once 4 inner plates or fewer are left, the heart is exposed (it glows, and the golem staggers). Before that the hook just bounces off it ("Armored!").
- **It fights back** every 8 seconds, in turn: it **hurls rocks** into your lanes, **slams** the ground (shaking 3 gold nuggets loose), hurls rocks again, then **regrows a plate** (outer layer first, and only while the heart is still covered).
- **Winning:** hook the heart. It pays $1,500 (before bonuses) and always drops a trinket, and any shortfall against the money target is forgiven. If time runs out with the golem standing, the run ends.
- **The field is the golem's alone:** no random loot, just the golem, its TNT and whatever its attacks bring (thrown rocks, slammed-loose nuggets). The heart, the plates and those nuggets are the level's only money, which is why the shortfall is forgiven (you carry less into level 6).
- **How hard it is:** the bot of [How hard is a boss?](#how-hard-is-a-boss) wins 75% with a build drafted on the way there (in about 41 s) and 51% with a plain hook (80 fights each). With one inner plate less, as it was until the inner plates had closed ranks for a while, it was 82% and 66%, and the fight played too easy. Earlier versions, for comparison: the first (one ring of 8 plates) played a bit too easy, the second (4 of 7 inner plates, an attack every 7 s, the lower ones behind the heart) too hard.

### Level 10: the Rock Snake

A snake of 20 stones winds around the whole field, past barrels of TNT. It never stops, so aim where it's going to be.

- **Break 10 of its 20 stones:** set off a barrel while the body slides past and a well-timed blast takes three to five at once. The barrels stand on your side of its path, so the snake never covers the one it's passing. The stones behind a gap slide forward, so **the snake gets shorter with every hit**.
- **Don't let it eat:** big rocks lie on its path, with a pulsing ring around them. Each one it reaches it swallows, and it grows a stone at its tail (never past 20, and not while stunned). That's the only way it grows back. Hook, drill or blow up the rock first and it stays short.
- **Its neck is heavy:** the 11 stones behind the head (weight 14) are too much for a plain hook. TNT, the Detonator, Blasting Cap and the Bore Drill don't care, and **Heavy Duty** lifts them. **Blasting Cap** is the best thing to bring: every stone you grab takes its neighbours along.
- **Take the head:** with 10 stones or fewer left it's stunned (gold glow, circling stars) and crawls at about half speed. Hook the head. Before that the hook bounces off ("Armored!").
- **It fights back** every 7 seconds, in turn: a **big rock drops onto its path** (up to 3 at a time), the cave **drops two TNT barrels** (up to 5 at a time), it **hisses and dashes**, then it **spits small rocks** into your lanes.
- **Winning** works like the golem: the head pays $2,600 (before bonuses) and drops a trinket, and any shortfall against the money target is forgiven. There's no random loot here either.
- **How hard it is:** with 10 stones to break instead of 11, a bot that aims badly at moving targets wins 22 of 40 fights with a typical level-10 build instead of 18, and 6 with a plain hook, as before. The other numbers are from when it took 11: the usual bot, which also misjudges how far to aim ahead, 40 fights each: a typical level-10 build wins 36 (in about 40 of its 65 s), that build without Heavy Duty 31, a plain hook 25, and the typical build plus Blasting Cap all 40 (in about 23 s). It eats about 2 rocks per fight. The first version (8 heavy stones, 16 to break, faster, 4 barrels) played too hard: the build without Heavy Duty won 6 of 20.

### Level 15: the Nugget Burglar

A goblin in a mask who lives in five burrows around the field and steals the gold lying about.

- **Watch the burrows:** two yellow eyes show which one he'll come out of, about a second ahead, and a ring marks the nugget he's after. He runs to it, spends 2.4 seconds stuffing it into his sack (the best moment to hit him), then dives into another burrow. He's safe while he's down there, for about a second.
- **Empty his sack:** it holds 8 nuggets at the start. The hook can't lift him yet, but every hit **knocks out 4**, and TNT, the Detonator or Blasting Cap going off beside him **knocks out 5**. Barrels stand next to nuggets he may come for.
- **Reel in what he drops:** the nuggets land around him and they're yours to take. Whatever you leave lying he may come back for, and each one he stuffs refills his sack (10 at most). Take the nugget he's after before he gets there and he only shakes his fist.
- **Hook him:** with his sack empty he's out of breath: slower, stealing nothing, and light enough for the hook.
- **He never attacks.** The fight is a race: you against his pockets.
- **Winning** works like the other bosses: he pays $4,000 (before bonuses) and drops a trinket, and any shortfall against the money target is forgiven.
- **How hard it is:** a bot that aims like a person (see below) wins 41 of 60 with a typical level-15 build (in about 41 of its 65 s), 25 with a plain hook and 45 with the typical build plus Blasting Cap.

### Level 20: King Rex

A dinosaur skeleton who has been down there for 66 million years and still thinks he's king: weathered, patched up with iron, a few ribs and teeth short, with a tarnished crown and green fire in one eye. He paces up and down, stopping every few steps to sniff around.

- **Pull his bones off, and choose which ones to leave.** You have to **tear them off**: the rope goes tight and he's dragged along until the bone gives. Heavy bones take longer, a stronger winch (Heavy Duty) or Turbo Reel is quicker. A bone you reel in is gone for good, and its money is yours.
- **He turns into what's left.** His bones are three groups: legs (2), tail (4), ribs and arm (5). Once two groups are gone he falls apart, and what's left of him gets up again as something else. From then on a hook can take his skull:

  | You left | He is now | How he moves | What he does | Bones to pull first |
  |---|---|---|---|---|
  | His legs | A **frog** | Leaps a long way (a dotted arc shows where he'll land), then sits still for 1.6 s | Rocks come down when he lands; bites | 9 |
  | His tail | A **dragon**, like in a dragon dance | Winds through the ground in waves, chasing his amber like a pearl. Hook the amber ($1,500) and he stops for 4 s to look for it; after that he keeps stopping | Bites, drops TNT | 7 |
  | Ribs and arm | A **king crab** | Scuttles sideways in quick bursts, then rests for 1.5 s | His claw pinches your rope and holds it; drops TNT | 6 |

  The bones he still has can go too: every one makes him slower, and without any he stays where he is. The line at the top left counts all three groups. His jaw belongs to none of them.
- **TNT shakes bones loose:** a barrel takes off up to four at once, Blasting Cap's little pop one. They lie on the ground, ready to reel in without any tearing. But whenever he stops, he calls the nearest loose one back (it glows green): **"Click! Back on."** So reel them in, blow them up, or use TNT as the last blow. (Once he has changed he calls nothing back.)
- **What he has lost, he can't use:** no tail, no sweep; no jaw, no bite; one leg and he limps; no legs and he sits down.
- **He roars before he does anything** (every 4.5 seconds): then his **tail sweeps** and knocks back a hook on its way out, or he **stomps** and rocks fall into your lanes, or his **jaws stay open** for a moment and snap at any rope that comes near his head (he holds it for 1.4 seconds). In between, a new barrel drops in.
- **The Warm Amber** in his belly is worth $1,500. You can get at it once three of his four ribs are off. A frog and a crab drop it: it rolls to the side and lies there for you.
- **Take his skull:** it pays $5,500 (before bonuses), any shortfall against the money target is forgiven, and he always drops his crown: the **Midas Crown**, which you can't get any other way.
- **How hard it is:** with a build drafted on the way there, the bot wins 80% of 210 fights: 74% if it goes for the frog, 86% for the dragon, 81% for the crab. He changes after about 39 s; after that the crab takes longest to catch (about 10 s, the others 5). With the 10 picks Practice gives you it wins about half. Before he could change shape it won 96%. Not playtested yet.

### Level 25: Big Gus

A furnace on legs, fat, lazy and a bit run down. He sleeps, and a conveyor belt feeds him: gold, rocks and coal come out of a pit, run through a tunnel and drop into the fire in his belly. While that burns, nobody can touch its glowing core.

- **Starve his fire:** 24 pieces are on the belt, and once only 5 are left it goes out. Everything you pull off counts.
- **Three alike burst.** Pull a piece out and the ones behind it roll up. If three or more of a kind meet, they burst, and the gap they leave may bring the next three together ("Chain x2!"). While the hook swings, whatever would burst glows as the hook passes the right piece.
- **Each kind bursts in its own way:** gold pays for every nugget, rocks jam the belt for 4 seconds, and coal burns a piece on either side along with it.
- **What reaches him he eats,** and for each piece two new ones come out of the pit (28 at most). In the pit and in the tunnel nobody can get at a piece.
- **He's too lazy to get up**, but every 8 seconds he does something: he pulls the lever and the belt runs five times as fast for 2 seconds, or he coughs and two small rocks land in your way, or his snoring shakes a TNT barrel loose. TNT near the belt blows the rocks off it. A Phoenix turns a rock on the belt into gold right where it lies, which can be the third one.
- **Hook the core:** with the fire out he slumps and the belt stops. The core pays $7,000 (before bonuses) and a trinket, any shortfall against the money target is forgiven, and he falls apart.
- **How hard it is:** the bot wins 74% with 10 picks, 83% with a full run's 19 picks and 42% with a plain hook. Not playtested yet.

### The ending

Beating Big Gus on level 25 **wins the run**. The miner rolls home through the evening on a cart full of gold, what's left of every boss goes on show, and the run is told in numbers: money, biggest haul, throws, treasures and everything you played with. Then there's one question:

- **Go home** (`H`): the run ends here, won.
- **One more rock** (`R`): on to the market and level 26, for as long as you last. The win stays yours, whatever happens down there.

A click or Space only hurries the cart along, it never picks an answer. Close the page before you've decided, and the run continues right there. The title screen counts the runs you've won, and there's an achievement for each answer: *Home for Dinner*, and *Just One More* for passing five more levels.

Which level ends the run is `ending_after` in `backend/app/data/levels.json`. A won run has the status `won` until the player decides (`go_home` and `keep_digging` in `backend/app/engine/game_engine.py`), and keeps `won: true` after that. The screen is `frontend/src/scenes/EndingScene.ts`, its pictures are in `art/endingArt.ts`. To see it without playing 25 levels: **Practice → See the ending** (nothing in it counts).

### How bosses work

Bosses live in `backend/app/data/bosses.json` (`GET /config/bosses`); the rules are in `backend/app/engine/boss_engine.py`, their bodies and animations in `frontend/src/components/golem.ts`, `rockSnake.ts`, `goblin.ts`, `kingRex.ts` and `bigGus.ts` (his belt is in `conveyor.ts`). A boss is made of ordinary field items (plates, stones and bones are rocks, the heart or head has category `boss`), so every hook, magnet, drill and blast already works on it. **Whatever works on rocks works on them too**: blasts, Thunderbolt, Phoenix, Bore Drill, Pebble the Golem, Pickaxe Throw, Sandstone, Rock Hammer, Knockout Coin, and what pays for rocks (Scrap Baron, Demolition Expert, Smelter). `backend/tests/test_rocks_on_a_boss.py` tries every one of them on every piece of every boss. Four things are different on purpose: the Phase Hook and the Harpoon Gun catch these pieces instead of flying through (you have to take them), Sandstone makes them lighter but not smaller (smaller ones would leave gaps in the armor), King Rex's bones fall off instead of breaking, and gold from a golem's plate lands beside him, out of your way. Dynamite refuses to destroy a heart you're carrying. The grab beats the boss (`boss.defeated`), and collecting the heart pays and drops the trinket; if the page is closed in between, the heart comes up when the run is continued. Try them from **Practice** (their levels are marked BOSS). Levels 5, 10, 15, 20 and 25 are no longer normal levels, so the seed pool's tuning doesn't apply to them.

The golem stands still, but its inner plates slide when one is lost. Where they go follows the same rule on both sides (`frontend/src/game/ring.ts` and `ring_offsets` in `boss_engine.py`, tested with the same table), so a blast hits the plates the player sees.

The snake moves, and the backend judges blasts by position, so both sides have to agree on where it is. The backend draws its loop from the run seed (`backend/app/engine/snake_path.py`) and sends it as evenly spaced points. The frontend slides the snake along them (`frontend/src/game/snake.ts`) and sends how far it has come (`boss_at`) with every grab, haul, explosion, Detonator, meal and attack; the backend then puts each stone where the player saw it. Closing up after a loss follows the same rule on both sides (`closeUp` and `_close_up`).

The burglar works the same way with a simpler path: for every heist the backend (`backend/app/engine/burglar.py`) picks a route (burrow, nugget, burrow), the frontend runs him along it (`frontend/src/game/burglar.ts`), and `boss_at` is how far he has come. The backend checks that he's really at a nugget before he may take it, and that he's out of his burrow when he's hit.

King Rex walks between two points, a few steps at a time (`frontend/src/game/fossil.ts`), and `boss_at` is how far he has walked. Where each bone sits on him is in `bosses.json`; the backend (`backend/app/engine/fossil.py`) keeps the bones there so blasts hit the right ones, and the frontend moves the same bones as a puppet. Tearing, sweeping, biting and pinching only cost time, so the frontend does them on its own. When only one group of bones is left the frontend asks for the change (`/change`), and the backend answers with the form: its numbers are in `bosses.json` (`forms`), its path comes from the run seed (`backend/app/engine/fossil_forms.py`). From then on `boss_at` minus the form's `since` is how far he has come along that path, and both sides work out his place from it in the same way (`frontend/src/game/fossilForms.ts`; one table of positions is tested on both sides). The poses are in `frontend/src/components/rexForms.ts`.

Big Gus's belt runs in the frontend (`frontend/src/game/belt.ts`); `boss_at` is how far it has come. The backend (`backend/app/engine/belt.py`) knows which pieces are on it and in what order. The frontend says which pieces touch (`/burst`) and which one has reached the fire (`/eat`), and the backend checks both and decides what's gone and what's new. Pieces behind a gap take a moment to roll up on screen; for the backend they already have.

### How hard is a boss?

The first bots were too good against bosses that move. They misjudged how far to aim ahead, but were right on average, and they compared about 70 possible throws in an instant. The bot that bosses are tuned with now plays more like a person: it notices about one in seven of the possible throws, takes 0.7 s to react, aims only half as far ahead as it should on average, and goes straight for the heart once that's open.

It agrees with the playtests so far (40 fights each, typical build, unless noted):

| Fight | Wins | Playtest |
|---|---|---|
| Golem, first version | 33 | "a bit too easy" |
| Golem, second version | 19 | "hard" |
| Golem, third version (3 of 7 inner plates to strip) | 32 | "much easier" |
| Golem now (4 of 8) | 60 of 80 (drafted build) | |
| Snake, first version | 6 of 20 | "hard" |
| Snake, second version (11 stones to break) | 29 | |
| Snake now (10 stones to break) | not measured the same way, see [level 10](#level-10-the-rock-snake) | |
| Burglar, first version | 17 | moving bosses are "much harder to aim" at |
| Burglar, second version (bigger) | 46 of 60 | "make it slightly harder" |
| Burglar now | 41 of 60 | |
| King Rex, before he could change shape | 23 of 36 (Practice's 10 picks), 39 of 40 (19 picks) | "easier to defeat than all the other bosses" |
| King Rex now | 42 of 90 (10 picks), 168 of 210 (drafted build) | |
| Big Gus | 216 of 290 (10 picks), 50 of 60 (19 picks) | |

**Rock items** help against every boss made of rock, without turning one into a pushover. Wins with a build that finds the fight hard (30-36 fights each, ±8 points of luck), without → with: Sandstone 64% → 83% at the golem, 61% → 67% at the snake; Pebble the Golem 64% → 75% and 61% → 64%. At King Rex (80 fights each, half with 10 picks, half drafted): Sandstone 64% → 70%, Pebble 64% → 84%. You decide what he turns into, so off him Pebble only breaks bones of a group you have started on.

### Items made for one boss

Some items that earn little are exactly right against one boss. None of them adds damage, and no boss needs one: they change what the boss does, and it's up to you to use the moment. In the game, the items only hint at it (Rock Hammer: "one good pull may start something"), so this table is a spoiler. The upgrade screen before a boss names it and marks what you have for it, the level intro says what you came prepared with, and Practice can hand you both (*Typical + the items against this boss*).

| Boss | Item | What happens | Fights won without → with |
|---|---|---|---|
| Rock Golem | Rock Hammer (trinket) | Pull off an outer plate and the two beside it crack: they crumble at a touch, and the hook flies on | 58% → 75% |
| Rock Golem | Pickaxe Throw | Stick it in his shoulder (it lights up when you aim at it) and that arm sits out 4 attacks | 58% → 69% |
| Rock Snake | Snake Boots (trinket) | It hates them and hisses where it would spit rocks; you hurl a boot onto its tail, and while it's held (3.5 s) a stone you pull out takes the next one with it | 69% → 83% |
| Rock Snake | Snake Charmer | Every 15 seconds the charm confuses it: it stops for 4 seconds with a question mark over its head, and doesn't attack | 57% → 62% |
| Nugget Burglar | Loose Change (trinket) | Every third time he comes out you toss him some coins near the winch, and he takes his time over them | 55% → 76% |
| Nugget Burglar | Lead Line | Also shows where he'll be when the hook gets there | 58% → 73% |
| King Rex | Rubber Band (trinket) | He'd rather bite your rope than swat it, and from further away; it snaps back, and while he's dazed (3 s) a bone you pull off takes the next one with it | 64% → 74% |
| King Rex | Mimic Pup | Digs up the bones that TNT shook off him and runs away with them before he can call them back | 64% → 71% |
| Big Gus | Handbrake | Stops his belt too, so hard that the front two pieces fly off and land on his head; it stands still until your hook is home | 77% → 92% |
| Big Gus | Dynamite Belt (trinket) | A few sticks end up on the belt: every burst takes two more pieces along on either side | 77% → 92% |

Measured with the bot of [How hard is a boss?](#how-hard-is-a-boss), 48-200 fights each and each pair with the same build and the same aim (for the Burglar, Snake Charmer and the Rubber Band, a bot that misjudges moving targets badly, as most people do). For Lead Line, the bot with the item aims where the ghost shows. Expect ±7 points of luck. Snake Charmer's 4 seconds are what one good shot takes: a full swing is 2.6 seconds, plus a moment to react and the flight. The hints are in the `against` field of the item (`trinkets.json`, `enhancements.json`), the rules in the effects `crack_plates`, `pin_tail`, `confuse_every`, `confuse_seconds`, `bait_every`, `rope_snap`, `fetch_bones`, `burst_reach`, and `disarm` in Pickaxe Throw's and `fling` in the Handbrake's `params`.

### The market after a boss

Beat a boss and Squint the mole opens his stall. It takes the place of the three free cards: what you buy here is all you get before the next level. He sells one random enhancement (drawn with the same [odds](#grades) as the cards after a level), shown as a question mark until you've paid for it: all you know is whether it's passive, active or a hook form. He can't read his own price tags either: the price has nothing to do with what it hangs on, so the best thing in the game may cost $50 and a dud $4,000. Take it or leave it. Your trinket slots and your bag are on the front of the stall, so you can put a trinket the boss dropped to use.

- **The price** is drawn from a deck of 7: 2 bargains ($50-200), 3 fair ones (20-60% of the next level's quota: $570-1,710 on level 6) and 2 steep ones (80-160%: $2,280-4,560).
- **What you can spend** is what you have beyond the target so far. If you were behind when you beat the boss, it's what you earned on the boss's level.
- **What it costs you** is the cushion for the levels ahead. The next level never asks for more than its own quota, whatever you spend; selecting the card shows both numbers before you pay. Select once to look, once more to buy.
- If you carry an active and the mystery is another one, it takes the place of yours. The card and Squint say so before you pay.
- **Can you afford it?** After the Rock Golem, with $2,000 to spend you can pay about 70% of all prices, with $3,000 about 80%. After the Rock Snake it's about 55% and 70%.
- **Without buying** you are one enhancement behind: the bot of the [balance simulator](#balancing) then earns about 7% less per level on levels 6-9 and takes about 6 seconds longer to reach the quota.

Is it worth it? In the balance simulator (typical run, levels 6-9, 24 seeds, passive enhancements only) one extra random enhancement earns about $385 more per level. An average price is about $1,500, so a purchase pays for itself after some 4 levels: a bargain at once, a steep one after 6 to 12.

The deck and the number of offers (1 to 3; the trinkets only fit on the stall with 1) are in `backend/app/data/market.json`; the rules are in `backend/app/engine/market.py` and `game_engine.buy`, the stall in `frontend/src/scenes/MarketScene.ts`. Practice has no market.

## Practice

*A test tool: only in the development version (`npm run dev`), not in the [version for players](#the-version-for-players).*

Press **Practice** (or **P**) on the title screen to play any level (1–25) on its own: pick the level, a theme (or Any) and whether you start with the upgrades a typical run has by then, the same plus the items made for that boss (boss levels), or a plain hook. You get a pre-tested field (of that theme when the pool has one) and the same quota as in a run. Practice doesn't count toward achievements. *See the ending* shows [the ending](#the-ending) with a made-up run. Afterwards, Space practices again and Esc goes back to the title. Handy for trying a level and saying whether it's too hard, too easy or doesn't make sense.

## Sound

Every sound is synthesised in code with Web Audio (`frontend/src/audio/`), like the art: no audio files. Throws whoosh, the winch clicks while reeling (lower and louder with heavy loads), grabs clunk (rocks thud), coins ding when the money lands (brighter for bigger hauls), crits chime, big hauls and jackpots get a fanfare, plus explosions, snake hisses, shattering crystals, bounces, lightning, transformations, achievements, the last-10-seconds tick and level jingles. Background music is a seeded groove in A minor pentatonic (`audio/music.ts`), new for every level, that gets busier in the last 10 seconds and ducks under the pause menu. Volume, music and sound effects levels are in Options. Sound starts after your first click or key press (browsers require it).

## Pause menu, achievements and the collection

Press **Esc** in a level to pause: Resume, Items, Achievements, Options, Save and quit. On the title screen, the buttons along the bottom open Items, Achievements and Options (keys **I**, **A**, **O**), and in the development version [Practice](#practice) (**P**). The globe at the top right changes the [language](#languages) (**L**).

**Phones and tablets** need no keyboard: a tap throws the hook (beside the picture too, where the thumbs rest), the pause button next to the level panel does what Esc does, and your active enhancement is the button at the bottom right. What a mouse only has to point at, a finger taps: an item's picture or a transformation's badge during a level pauses it and opens the Items screen on that item, and a trinket between levels opens a card with what it does and a button to swap it. Menus have larger buttons and text there. All of this adapts through `frontend/src/ui/touch.ts` (`TOUCH`, `forTouch(touch, desktop)`): use it for any new hint that names a key, for small buttons, and never leave something behind a hover only.

- **Items:** during a run it opens on *Yours*, everything you own. The other pages have every live enhancement, trinket and transformation. Items you've owned in any run are revealed; the rest show as ???. Bright tiles are what you own this run (for trinkets, the ones in use; a faded one is in your bag), and locked trinkets say which achievement unlocks them. The Transformations tab shows every family with the pieces you have lit up.
- **Achievements:** 49 of them in five groups (Progress, Skill, Builds, Bosses, Odd Jobs; ten at most fit on a page), with progress bars. Every boss has its own. Some are hidden until unlocked. An unlock shows a toast over whatever screen you're on.
- **Options:** volume, music and sound effects levels (Left/Right), screen shake, particle effects (full or reduced), graphics (sharp or fast), the controls, reset progress, and the language (the globe at the top right).

Three trinkets start **locked** and only drop from chests once their achievement is unlocked: Golden Gloves (Deep Pockets: $20,000 in a run), Hourglass of Ages (Into the Dark: reach level 6) and Titan Winch (Rock Bottom: 8 rocks in one level).

### Sideways and full screen on phones

Held upright, a phone shows a **Play sideways** button; the title, the pause menu and Options have **Full screen**. The choice is remembered on the device (`frontend/src/ui/sideways.ts`), and Options can undo it.

| | What happens | Browser bars |
| --- | --- | --- |
| Android | Real full screen, with the screen locked sideways. On the next visit the first tap goes back to it | Gone |
| iPhone | Web pages can't go full screen or lock the screen there, so the page turns the game itself while the phone is upright. That works with the rotation lock on too | Stay |
| Opened from the home screen (Share → *Add to Home Screen*) | Opens like an app, sideways (`frontend/public/manifest.json`) | Gone |

When the page turns the game, Phaser still thinks it's upright, so `attachGame` corrects its size and `unturn` every touch.

**The guide to the home screen** (`frontend/src/ui/homeGuide.ts`) opens by itself on an iPhone's or iPad's start screen until it's been answered once; on iPhones, *Full screen* opens it again. It saves the player's progress, then shows where to tap in the browser they're in (Safari 26 and later, older Safari, Chrome, others; inside another app it sends them to Safari first). What decides all this is in `frontend/src/game/homeScreen.ts`:

- The home screen version has storage of its own, so the guide saves the progress under a save code and the app opens with `/?save=CODE`. That address comes from the manifest: the backend answers `/manifest.json?save=CODE` with it (`backend/app/frontend.py`).
- Safari reads the manifest once, as soon as the page names it. So `index.html` doesn't name it: `nameManifest` does, on iPhones only once the code is known.
- The app uses that code once, so erased progress stays erased. An app that comes without one asks for it, once; new players come with `/?save=new` and aren't asked.
- The development server always answers with the plain manifest, so there the app asks. To try the whole trip, use the published version (below).

### Saved runs and save codes

Your run is saved all the time. Close the page, reload it or press *Save and quit*, and the title screen offers to continue where you were, in the middle of a level too, with the time you had left (so quitting isn't a free retry). *New run* asks before it gives up the saved one. Practice levels aren't saved, and a run that's lost, or won and ended, is gone.

There are no accounts. Progress (unlocks, lifetime stats, items found, settings) lives in your browser. To go on elsewhere, get a **save code** under Options and enter it on the other device, from its title screen. The browser remembers its code and saves under it after every level, on game over and on *Save and quit*. Loading a code adds to the progress a device already has instead of replacing it, and the run played last wins; settings stay per device. Whoever has the code can load the progress.

How it works: the backend writes every change to a run to the database (`backend/app/services/run_store.py`, `database.py`); the browser remembers the run's id, clocks and achievement counts (`frontend/src/game/savedRun.ts`) and merges progress (`profile.ts`, `saveCode.ts`). If the database can't be reached, the game plays on from memory and saves again as soon as it can.

### Languages

The game speaks **English, Traditional Chinese** (in the words used in Taiwan) **and Japanese**. It starts in the browser's language and remembers a choice on that device; changing it opens the page again, and a run goes on from the title screen. The name and logo *One More Rock*, Practice and other development texts stay English. So does the backend: translating is the frontend's job (`frontend/src/i18n/`).

| To add | Do this |
| --- | --- |
| A text on screen | Write it in English as `t("Level {n}", { n })`, and add a line for it to `zhHant/words.ts` and `ja/words.ts`. Without them it doesn't compile. If one English text needs two translations, tell them apart with a note after a `#`: `t("Level {n}#of an item", { n })` |
| An enhancement, trinket, transformation, achievement, boss or theme | Add its id with name and description to `zhHant/content.ts` and `ja/content.ts` (plus the boss hint or the achievement's reward, if it has one). `npm test` lists what's missing, and numbers that differ from the English description |
| A language | Add it to `LANGUAGES`, `WORDS` and `match` in `index.ts`, `CONTENT` in `content.ts` and its fonts in `fonts.ts`, with a folder like `ja/` |

Letters come from the fonts of the player's device, so there's nothing extra to download. Phaser only breaks lines at spaces, which Chinese and Japanese don't have: `lines.ts` breaks them between words, never before a closing mark, and keeps a number with what it counts.

### Achievements

Achievements are register 4 (`backend/app/data/achievements.json`): each one watches a stat (`backend/app/schemas/achievement.py` lists them) over a level, a run or a lifetime, so most new achievements are a JSON entry. The frontend counts the stats in `frontend/src/game/achievements.ts`.

## Registers: logging enhancements and trinkets

Two JSON files are the place to log ideas. Add an entry, then run the check. Once an item goes live, it also needs its Chinese and Japanese texts ([Languages](#languages)).

| Register | File | Holds |
|---|---|---|
| 1 | `backend/app/data/enhancements.json` | **Passive** enhancements (always on once picked) and **active** enhancements (the player triggers them, `charges` times per level) |
| 2 | `backend/app/data/trinkets.json` | **Trinkets**: equipment that golden chests will drop |

Every entry has a `status`:

- `planned` — a logged idea. Not used by the game, so anything goes.
- `live` — used by the game. Only allowed for things the game supports today (supported effects, and active actions that are implemented). Live enhancements are the pool offered after each level; live trinkets are what chests can drop.

Check both registers (catches typos, duplicate ids and live entries the game can't run):

```bash
cd backend && source .venv/bin/activate && python -m app.registers
```

The backend refuses to start if a register is invalid, so run the check after every edit.

**Enhancement fields:** `id`, `name`, `description`, `kind` (`passive`/`active`), `status`, `max_stacks`, `min_level` (not offered before this level), `grade` (`B`/`A`/`S`/`SS`: how strong it is, which decides how often it turns up; every live entry needs one), `hook_form` (makes it a hook form; one per run), `useless_with` (hook forms that leave it nothing to do; not offered once the run has one), `notes` (free text, any language).
Passive uses `effects`. Active uses `action` (a name such as `add_time`), `params` (numbers for the action) and `charges`.

**Trinket fields:** `id`, `name`, `description`, `grade` (as above), `status`, `effects`, `notes`.

**Effects** (values are added once per stack):

| Key | Meaning | In game? |
|---|---|---|
| `reel_speed_mult` | Reel speed, 0.2 = +20% | Yes |
| `shoot_speed_mult` | Shoot speed, -0.15 = -15% | Yes |
| `grab_radius` | Extra grab distance, px | Yes |
| `magnet_radius` | Small-gold magnet range, px | Yes |
| `capacity` | Extra small items per throw | Yes |
| `max_lift_weight` | Heaviest liftable item | Yes |
| `strength` | Heavy loads slow you less | Yes |
| `homing` | Turn rate toward treasure ahead of the hook, rad/s | Yes |
| `curve_radius` | Boomerang (set aside for now): the path curls with this radius, px | Yes |
| `wave` | Serpentine: wave amplitude, radians | Yes |
| `wall_bounces` | Bounces off the side and bottom walls, each aimed at the nearest treasure | Yes |
| `plain_bounces` | Bounces off those walls that take no aim; after one nothing steers the hook any more | Yes |
| `obstacle_bounces` | Bounces off barrels and snakes | Yes |
| `gravity` | Turn rate toward heavy treasure, rad/s | Yes |
| `chain_radius` | After a grab, leap to an item this close, px | Yes |
| `chain_chance` | Chance of that leap (0 to 1), once per throw | Yes |
| `orbiters` | Pebbles circling the hook (they need `stick_capacity` for their catch) | Yes |
| `phase` | 1 = pass through rocks, barrels and snakes | Yes |
| `vacuum_radius` | Pull every liftable item (any size) within this distance, px | Yes |
| `drill` | 1 = shred rocks on contact and keep going | Yes |
| `grab_any_size` | 1 = keep going after grabbing items of any size, up to capacity | Yes |
| `crit_chance` | Critical hit chance, 0.05 = +5% | Yes |
| `time_bonus` | Extra seconds per level | Yes |
| `value_mult` | Item value, 0.1 = +10% | Yes |
| `loot_eaten` | Share of each haul lost, 0.25 = 25% | Yes |
| `swallow_chance` | Chance per throw that all of it is lost, 0.1 = 1 in 10 (never a boss's heart) | Yes |
| `squirm` | The hook squirms while you aim: 0 = a steady swing, 1 = a wild one | Yes |
| `rock_value_per_weight` | Rocks pay at least this much per unit of weight | Yes |
| `no_crit` | 1 = critical hits disabled | Yes |
| `steady` | The hook swings this much slower through the middle, 0.15 = 15% | Yes |
| `empty_reel` | An empty hook reels faster, 2 = three times as fast | Yes |
| `momentum`, `momentum_max` | Reel speed for every throw in a row that brings something back, and the most it can add up to, 0.1 = +10% | Yes |
| `buzzer` | What gets home in the last 10 seconds pays this much on top, 1 = double | Yes |
| `golden_soil` | A nugget grows one size (`grows_into` in `minerals.json`) every this many seconds | Yes |
| `deep_value` | Value of what lies in the bottom third, 0.3 = +30% | Yes |
| `rock_shrink`, `rock_lighten` | Rocks are this much smaller and lighter (their value stays) | Yes |
| `mixed_bag` | $ for three different kinds in a row | Yes |
| `flip_win`, `flip_loss` | A coin for every item: +50% on heads, -30% on tails (0.5 and 0.3) | Yes |
| `mule_loads` | Heavy loads per level that come up at full speed | Yes |
| `magpie` | 1 = a miss sends the magpie for the nearest small nugget | Yes |
| `chest_gold` | Extra gold in chests, 0.5 = +50%, also next to a trinket | Yes |
| `insurance` | Pays what's missing at the end of a level, up to this share of its quota, once | Yes |

The other keys, with what they do, are in `Effects` (`backend/app/schemas/upgrade.py`).

**Hook forms** in game: `sandworm`, `black_hole`, `bore_drill`, `kraken`, `midas_claw`. Any other form name can be logged as `planned`.

**Active actions** (with the `params` each needs):

| Action | Params | In game? |
|---|---|---|
| `destroy_carried` | – | Yes |
| `add_time` | `seconds` | Yes |
| `boost_reel` | `mult`, `seconds` | Yes |
| `value_boost` | `mult`, `items` | Yes |
| `explode_at_hook` | `radius` | Yes |
| `smelt_carried` | `per_weight` | Yes |
| `smash_rock` | `nuggets`, `disarm` | Yes |
| `thunderbolt` | – | Yes |
| `slow_swing` | `mult` | Yes |
| `harpoon` | – | Yes |
| `deliver_tnt` | `barrels`, `boss_barrels` | Yes |
| `quake` | `rise`, `sink`, `boss_seconds` | Yes |
| `random_pull` | – | Yes |

`charges` are uses per level.

Any other action name (e.g. `magnet_pulse`, `reveal_values`) can be logged as `planned`.

Browse them through the API: `GET /config/enhancements?kind=active&status=planned&tag=game_changer`, `GET /config/trinkets`.

**Synergy design:** [`docs/synergy-design.md`](docs/synergy-design.md) explains how items combine: every item changes one part of a throw (trajectory, payload, trigger, familiar, field or pact), pairs can have **named synergies** (`synergies` on an enhancement; the game does and shows the ones with `"live": true`, see [Combos](#combos)), and owning 3 items of a family triggers a **transformation** (register 3, `backend/app/data/transformations.json`; `GET /config/transformations`). Enhancements can also be **charms** (`kind: "charm"`): one-shot consumables, not built yet.

**Readable catalog:** [`docs/enhancements.md`](docs/enhancements.md) lists every enhancement and trinket, game changers first, then live ones, then planned ideas by theme. It is generated, so edit the JSON and regenerate it:

```bash
cd backend && source .venv/bin/activate && python -m app.registers --markdown ../docs/enhancements.md
```

**Tags** (optional list on an enhancement): `game_changer` (changes how the game plays, not just numbers), `ready` (planned, but only uses effects the game supports, so the simulator can measure it), and themes: `hook`, `economy`, `time`, `risk`, `field`, `crit`, `control`, `companion`, `synergy`, `structure`. List one tag with `python -m app.registers --tag game_changer`.

**Planned entry notes** follow a pattern: `Needs:` the new mechanic it requires, `Balance:` the target and what keeps it in check.
- Each level lasts **60 seconds**. Reach the target money to go to the next level; otherwise the run ends.
- **Difficulty:** every level has a **fixed quota**, the same for every player and every seed (`backend/app/data/levels.json`). Targets are cumulative, so money above a target carries over. Each field is generated to fit its quota: its quota-counting value (liftable items, weighted by `quota_weight`) lands within ±6% of quota × the level's *abundance*, topped up with gold if the seed rolled a poor field and thinned out if it rolled a rich one. Fields grow from about 51 items on level 1 to 107, rocks get more common and big gold and gems sit deeper. After level 10, quotas grow 6% a level while fields grow only 1.5%, so each level asks for a bigger share.
- **Valuables:** every map of a level holds **exactly the same number of each valuable item**, whatever the seed or theme; only where they are, and the gold, rocks and pots around them, change. The counts are in `levels.json` (`valuables`) and never fall from one level to the next:

  | Level | Golden chest | Diamond | Ruby | Crystal cluster | Giant gold | Diamond Mole | Golden Scarab |
  |---|---|---|---|---|---|---|---|
  | 1 | 2 | | | | | | |
  | 2 | 2 | 1 | 1 | 1 | 1 | | |
  | 3 | 2 | 1 | 2 | 2 | 1 | 1 | 1 |
  | 4–8 | 2 | 2 | 2 | 2 | 1 | 1 | 1 |
  | 9 | 3 | 2 | 3 | 3 | 1 | 1 | 1 |
  | 10+ | 3 | 3 | 3 | 3 | 1 | 1 | 1 |

  Set pieces draw from these counts (a Gem Pocket uses up a diamond and a ruby) and the rest are scattered. Gem Cave doesn't hold more gems than other themes: it keeps them close together. (Level 5 is the boss's, so its row isn't used.) What a chest pays is still a surprise ($100–700).
- **Level design:** every level has a **theme** (The Mine, Gold Rush, Critter Den, Rockfall, Gem Cave, Powder Keg) that changes what spawns, shown when the level starts and in the level panel. Each level also gets 1–4 hand-designed **set pieces** (TNT Vault, Nugget Vein, Boulder Gate, Rock Shelf, Snake Nest, Crystal Grotto and more) before the rest is filled at random; set pieces are never thinned out. **Blockers are capped:** items a basic hook can't lift (boulders, giant gold) may hide at most 10% of a field's treasure value, meaning every throw that could reach it would stop dead on one. The generator moves offending blockers (mostly toward the bottom, where little sits behind them) and, in a crowded field, removes the worst. The random fill places at most 6 such items. Boulder Gate and Giant Dig block on purpose and don't count. Everything is placed **within the hook's swing** (70° either side of the winch, with a 2° margin), creature paths and mid-level spawns included, so nothing sits in a corner no throw can reach. Data: `backend/app/data/setpieces.json`.
- **Pre-tested fields:** for levels 1–10, runs play one of 16 fields per level that the balance simulator tested and kept because a typical run reaches the quota close to the level's target time (`seed_pool` in `levels.json`). That cut the spread between fields of the same level from ±7–22 s to ±2–8 s. Levels past the pool use the run's own seed. See **Balancing** for how to rebuild it.

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Quota | $1,350 | $1,750 | $2,000 | $2,300 | $2,550 | $2,850 | $3,150 | $3,500 | $3,950 | $4,450 |
| Target (cumulative) | $1,350 | $3,100 | $5,100 | $7,400 | $9,950 | $12,800 | $15,950 | $19,450 | $23,400 | $27,850 |


## Graphics

Three proposals for a new look are in [docs/art-proposals](docs/art-proposals/README.md); what follows is the look the game has today.

Everything you see is drawn in code with the Canvas 2D API; there are no image files. Textures are painted once and then used as images. In `frontend/src/art/`:

- `textures.ts` (gold, rocks, gems, bosses; nuggets and rocks get 3 shapes each), `itemArt.ts` (chest, TNT, pot, mole, scarab, snake, crystals), `companionArt.ts`, `minerArt.ts`, `hookArt.ts`, `rexArt.ts` (King Rex, bone by bone), `gusArt.ts` (Big Gus and his belt): everything in and above the ground.
- `scenery.ts`: sky, hills and the earth, which changes every five levels. `decor.ts` adds each level's own bits (mine supports with lanterns, pale veins, caves), seeded, looks only, and nothing that could pass for treasure.
- `icons.ts`: a picture for every enhancement, trinket and transformation, by id, built from the shapes in `iconParts.ts`. **A new item needs one** (a test checks that every live item has a picture; without one it shows a chest). `ui/icon.ts` puts them on screen.
- `plates.ts`: the wood-and-brass boards, buttons, cards and tiles behind every menu. `logo.ts`: the title.
- `effects.ts`: dust, sparkles, explosions and coins flying to the money counter.

In `frontend/src/components/`:

- `miner.ts`: the miner and winch (a hand on the hip while aiming, both on the crank while reeling, gritted teeth under a heavy load; $300 or more gets a fist pump; $800 or more, a trinket or a critical hit gets the hat waved). `photo.ts`: the Old Camera's photograph of the ground. Hook forms are drawn in `drawHook.ts`, along the rope's real (possibly curved) path.
- `spectacle.ts`: the big moments. Transformations, trinkets flying to their place, haul counts, the last seconds and the "Time's up!" sign.
- `magnetView.ts` and `auras.ts`: what Magnetron and the other transformations look like. `ambience.ts`: lanterns and dust. `titleShow.ts`: the miner hauling at the title's O.

Effects follow the settings *screen shake* and *particle effects*. Anything that repeats on every grab stays small (no shake, no flash).

**Animation:** items grabbed from a distance (magnet, Black Hole, pebbles, Lodestone, lightning, Kraken lash) fly onto the hook instead of jumping; the claw opens wide as it flies out and snaps shut on a load; carried loot sways on the rope and caught creatures struggle; collected items shrink into the winch; the miner heaves harder on heavy loads, hops on big hauls and flinches at snake bites; the money counter rolls up and the timer swells on every tick in the last 10 seconds.

The hook (`frontend/src/entities/Hook.ts`) flies along a path: its heading can be changed mid-flight by stacking trajectory modifiers (curve, wave, homing, gravity, wall and obstacle bounces, chain leaps), and reeling brings it back along that path (curves and waves pull taut and come straight home).
- `frontend/src/ui/`: the in-level HUD (`hud.ts`) and shared text and panel styles (`style.ts`).

**Loading:** nothing is painted while you play. The title screen paints everything that can be in a level (with a progress bar) and the first level's scenery, then the pictures of items while its menu is showing; the screens between levels paint the next level's scenery, a few milliseconds per frame (`art/preload.ts`, `art/slices.ts`). The game runs on real time, not on frame counts, so a slow computer shows fewer frames but never slow motion (Phaser's own frame smoothing did exactly that for the first seconds of a level, so it's off).

**Slow or broken connections:** the backend decides what everything pays, so calls go out one after another (`game/requestLine.ts`) and a throw's whole haul is one call. If an answer takes more than 1.5 s, the game holds still, clock included, and says so; dropped calls are tried again for about a minute. If an answer got lost on the way, the level goes on from the run as the backend has it.

The world is 1872 × 1053 game units (backend `level_engine.py` and frontend `config.ts` must agree); the canvas scales to fit the window. The HUD and menus are laid out in a fixed 1440 × 810 UI space scaled up by `UI_SCALE` (the HUD is one scaled container; menus zoom their camera), so zooming the world out never shrinks the text or buttons.

## Roadmap

| Milestone | Content |
|---|---|
| 0.1 | Project setup, `/health` check ✅ |
| 0.2 | Hook swing/shoot/reel, minerals, timer, target money ✅ |
| 0.3 | Backend: seeded level generation, scoring rules, run state; TNT barrels; golden chests ✅ |
| 0.4 | Hook upgrades (choose 1 of 3 after each level); critical hits; rubies; giant gold and boulders ✅ |
| 0.5 | Active enhancements; trinkets from golden chests; crit / time / value effects ✅ |
| 0.6 | Saved runs and save codes ✅; fossils unlock special rewards |

## Items

| Item | Value | Notes |
|---|---|---|
| Small gold | $50 | Light, fast to reel in |
| Gold | $150 | Normal |
| Large gold | $400 | Heavy, slow |
| Giant gold | $650 | Needs Heavy Duty, from level 2; doesn't count toward the quota |
| Diamond | $800 | Very valuable, +2% reel speed for the run, from level 2 |
| Ruby | $500 | +3% crit chance for the run, from level 2 |
| Golden chest | $100–$700 | Random gold (equipment in 0.5) |
| Small / large rock | $20 / $60 | Heavy obstacles |
| Clay pot | $20–$250 | Random coins, light |
| Crystal cluster | 3 × $300 | Shatters into 3 shards when hooked, from level 2; all three add +1 px grab range for the run |
| Mole | $40 | Moves back and forth, from level 2 |
| Diamond Mole | $650 | A mole carrying a diamond; rarer, from level 3. It counts as a gem for everything that's about gems (Gem Pouch, Gem Spark, Storm in a Bottle, Prism Claw, Echo Grab), and as either of the two in a Mixed Bag. +2% reel speed for the run, like a diamond |
| Golden Scarab | $500 | Small, fast, zig-zags; rare, from level 3 |
| Snake | – | Bites: the hook comes back empty and you lose 4 s, from level 2 |
| Boulder | $150 | Needs Heavy Duty, from level 3 |
| TNT barrel | – | Explodes and destroys nearby rocks, from level 2 |

All item data lives in `backend/app/data/minerals.json`. Creatures have a `motion` range (sway, bob, speed); each spawned one picks its own path from the level seed, so the backend always knows where it is: x = x0 + sway·sin(speed·t + phase), y = y0 + bob·sin(2·speed·t + phase). `quota_weight` says how much of an item's value counts toward the level quota: creatures are bonus money (0), crystals take extra throws (0.5).

## Tech stack

| Part     | Stack                                        |
|----------|----------------------------------------------|
| Frontend | Phaser 3, TypeScript, Vite, Vitest           |
| Backend  | Python 3.11+, FastAPI, Pydantic, Pytest      |
| Database | SQLAlchemy: SQLite here, Postgres online |

## Architecture

The frontend and backend are independent applications that talk over HTTP.

- **Frontend** — rendering, hook movement, collision, animation, UI, audio.
- **Backend** — game rules, level generation, upgrade selection, run state.
  - `app/engine/` holds game rules, independent of FastAPI.
  - `app/api/` holds thin HTTP endpoints that only delegate to engines/services.
  - All randomness goes through `app/core/rng.py` (seeded, deterministic).
  - Game state must stay serializable; content (minerals, upgrades, levels) lives in JSON under `app/data/`.

```
gold-miner-roguelite/
├── frontend/
│   ├── src/        (scenes/, entities/, components/, api/, ui/)
│   ├── tests/
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/        (game.py, player.py)
│   │   ├── core/       (config.py, rng.py)
│   │   ├── engine/     (game, hook, level, upgrade, difficulty engines — placeholders)
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── data/       (minerals.json, upgrades.json)
│   │   └── services/
│   ├── tests/
│   └── requirements.txt
└── README.md
```

## Prerequisites

- Node.js 18+ (tested with 22) and npm
- Python 3.11+

## Backend setup and start

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```

Endpoints (full list at `/docs`):

| Endpoint | Purpose |
|---|---|
| `GET /health` | Health check |
| `GET /config/minerals` | Item definitions |
| `GET /config/upgrades` | Upgrade pool used in game (live passive enhancements) |
| `GET /config/enhancements` | Register 1, filter with `?kind=` and `?status=` |
| `GET /config/trinkets` | Register 2, filter with `?status=` |
| `GET /config/transformations` | Register 3 |
| `GET /config/achievements` | Register 4, filter with `?status=` |
| `GET /config/levels` | The level plan: fixed quota and field richness per level |
| `GET /config/themes` | Level themes |
| `POST /game/runs` | Start a run (optional `{"seed": 123, "achievements": [...]}`; unlocked achievements add trinkets to the drop pool); returns the run with level 1 generated. Add `"practice": {"level": 6, "archetype": "rockfall", "build": "typical" or "none"}` to play one chosen level |
| `GET /game/runs/{id}` | Current run state |
| `POST /game/runs/{id}/grab` | Hook grabbed item `{"item_id", "boss_at"?, "dynamo"?}` (`boss_at` = how far a boss snake has slid, also for `explode`, `boss` and `actives`; `dynamo`: the full Dynamo let go); on-grab payloads answer (transmuted, echo copies, blasted rocks, time bonus, lightning) |
| `POST /game/runs/{id}/collect` | Hook brought item `{"item_id", "haul_size"?}` back (`haul_size` = items in the same throw); returns money earned, crit, the coin (`heads`/`tails`), what's in the Mixed Bag (`kinds`), and what triggers did (spawned/destroyed items, refills, bonuses, transformations) |
| `POST /game/runs/{id}/haul` | Everything one throw brought back, `{"item_ids", "haul_size"?, "boss_at"?}`, all or nothing: the same answer as `collect` for each item. The game uses this one |
| `POST /game/runs/{id}/gold-rain` | Gold Rain Totem: returns the nuggets that fell |
| `POST /game/runs/{id}/grow` | Golden Soil: the nugget `item_id` grows one size; returns it as it is now (null: no room) |
| `POST /game/runs/{id}/explode` | Hook touched barrel `{"item_id"}`; returns destroyed rock ids (and Demolitionist nuggets) |
| `POST /game/runs/{id}/boss` | The boss's next attack; returns what it did and the items it spawned |
| `POST /game/runs/{id}/eat` | A boss snake reached a rock on its path, King Rex calls a loose bone back, or a piece on Big Gus's belt reached the fire `{"item_id", "boss_at"}`; returns what's gone and what there is now instead (a stone, a bone, new pieces), if anything |
| `POST /game/runs/{id}/change` | King Rex has only one group of bones left `{"boss_at"}`: returns the `form` he turns into (frog, dragon or crab, with its path) and what `fallen` out of him (the amber) |
| `POST /game/runs/{id}/burst` | Three or more alike touch on Big Gus's belt `{"item_id", "boss_at"}` (one of them); returns the pieces that are gone and what the gold among them paid |
| `POST /game/runs/{id}/unload` | Lightning pulled pieces off Big Gus's belt `{"item_ids", "boss_at"}`: the row closes up now, they pay when they arrive |
| `POST /game/runs/{id}/steal` | A burglar boss stuffed a nugget into his sack `{"item_id", "boss_at"}`; returns the nugget if he got it, and what's in his sack |
| `POST /game/runs/{id}/hit` | The hook hit a burglar boss `{"boss_at"}`; returns the nuggets that fell out of his sack |
| `POST /game/runs/{id}/finish-level` | Time is up; returns pass/fail, what the Insurance Policy paid (`insured`), the next level and 3 upgrade choices, or after a boss the market (`run.market`: offers, prices, what can be spent) |
| `POST /game/runs/{id}/go-home` | After the last boss (status `won`): the run ends, won |
| `POST /game/runs/{id}/keep-digging` | After the last boss: on with the run, by way of the market |
| `POST /game/runs/{id}/market` | After a boss: buy one of the enhancements on sale `{"upgrade_id"}`; returns the run |
| `POST /game/runs/{id}/market/leave` | Done at the market, with or without buying: the next level starts |
| `POST /game/runs/{id}/upgrades` | Pick one of the offered upgrades `{"upgrade_id"}` |
| `POST /game/runs/{id}/trinkets` | Between levels: the trinkets to use, `{"trinket_ids": [...]}` (owned ones, at most `trinket_slots`); returns the run with its effects updated |
| `POST /game/runs/{id}/drill` | Bore Drill shredded rock `{"item_id"}` |
| `POST /game/runs/{id}/shatter` | Hook hit crystal `{"item_id"}`; returns the shards it broke into |
| `POST /game/runs/{id}/actives` | Use an active `{"enhancement_id", "item_ids"?, "x"?, "y"?, "arm"?}` (`arm` = the shoulder of the Rock Golem a pickaxe hit); returns uses left, destroyed and new items, and where things lie after an earthquake (`moved`) |
| `POST /game/runs/{id}/resume` | Continue a saved run: what was on the hook is back in the field, and items do what they do in the current version |
| `GET /player/saves` | Whether this server keeps save codes |
| `POST /player/saves` | Save progress under a new code |
| `GET`, `PUT /player/saves/{code}` | Load or update the progress under a code |
| `PUT /play/visit` | [Play statistics](#who-plays-and-how-long): how this visit went so far (the last one counts) |
| `POST /play/forget` | Delete a player's play statistics `{"player"}` |
| `GET /play/report` | The play statistics as a page (`?days=7`, `30` or `365`); online only with `REPORT_PASSWORD` |

Runs and save codes are kept in `backend/saves.db` (SQLite, created on the first save, not in git). Set `DATABASE_URL` to use another database, for example `postgresql://...`, or to nothing (`DATABASE_URL=""`) to keep runs in memory only. Runs are dropped after 30 days without play and codes after a year without use, or the oldest ones when there are more than 20,000 of either. That stays well within the 1 GB of a free database (20,000 runs take about 130 MB).

Check it: <http://localhost:8001/health> returns `{"status":"ok"}`. API docs: <http://localhost:8001/docs>.

CORS allows `http://localhost:5180` and `http://127.0.0.1:5180` by default.
Override with a comma-separated `CORS_ORIGINS` environment variable.

## Frontend setup and start

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5180>. You should see the **One More Rock** title screen; without the backend it says that it's waiting for it.

The backend URL defaults to `http://localhost:8001`. To change it, copy
`frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL`.

### The version for players

`npm run dev` is the development version. Players get one without the test tools: the built game (`npm run build`, which the `Dockerfile` uses) is always that version, so there's nothing to switch before publishing. To see it while developing, start the frontend with this instead:

```bash
npm run dev:player
```

| | Development | For players |
|---|---|---|
| Practice (button, **P** key and screen) | yes | no |
| Backend status and messages about the backend | yes | "Can't reach the game server. Trying again..." |
| Server: `practice` in `POST /game/runs` | yes | refused (403) |
| Server: `/docs`, `/config/enhancements` (with planned ones), `/config/themes` | yes | not there (404) |

The switches are `IS_DEV` in `frontend/src/config.ts` and `Settings.published` in `backend/app/core/config.py` (on when `STATIC_DIR` is set, so when the backend serves the built game). Hide any new test tool behind them.

## Publishing

Online, the game is **one service**: the backend answers the API and also serves the built frontend (`backend/app/frontend.py`), so there's one address, no CORS and nothing to configure. The `Dockerfile` builds both. To try it exactly as players would get it (needs Docker):

```bash
docker build -t one-more-rock . && docker run --rm -p 10000:10000 one-more-rock
```

Then open <http://localhost:10000>.

**On Render** (`render.yaml` describes the service): open <https://render.com/deploy?repo=https://github.com/rulu5689/gold-miner-roguelite>, sign in with GitHub and confirm. Render asks for `DATABASE_URL` (see below; without a value the game runs, but saves are lost at every restart). Pushing to `main` does **not** update the live game: press *Manual Deploy* in the Render dashboard once you've playtested a version. Any other host that runs a Dockerfile works too; it should set `PORT` or use 10000.

Good to know:

- **The database** is any Postgres. Create one near the server (the free plan of [Neon](https://neon.com/pricing) in AWS US West 2 fits; Render's own free Postgres is deleted after 30 days) and put its connection address in `DATABASE_URL` on the host: *Environment* in the Render dashboard. It contains the password, so it never goes in this repository. The tables are created on the first use.
- With a database, runs survive a restart, a new version and a free server falling asleep. While the database is unreachable, games go on; only runs the server doesn't have in memory can't be continued. What couldn't be saved is saved as soon as the database is back, or at the latest when the server shuts down; only a server that's killed during an outage loses the last changes. In the host's log, look for `Database problem, playing on without it`.
- While the server wakes up or restarts, the game keeps trying for about a minute and says what it's waiting for, on every screen (`frontend/src/game/requestLine.ts`, `frontend/src/scenes/flow.ts`). If there's no getting through, the run is saved and a button leads back to the title. Coming back to the game after a break wakes the server right away.
- **Paused games keep the server awake.** Render's free plan puts it to sleep after 15 minutes without a request. A game that's open but asks for nothing (paused, at the title, choosing a card) sends one to `/health` every 10 minutes (`frontend/src/api/keepAwake.ts`), which doesn't touch the database. It stops after two hours without a key, click or touch, so a forgotten tab doesn't keep the server up. A phone that's locked or showing another app sends nothing: phones stop web pages in the background.
- **One server process only**, because runs are read from memory first (the last 24 hours, at most 2,000). In a test container with half a CPU and a database next to it, 100 simulated players at once got answers in about 30 ms (95% within 0.6 s) and used 100 MB.
- `THIRD_PARTY_NOTICES.md` ships with the game as `/THIRD_PARTY_NOTICES.txt`, as Phaser's licence asks.

### Who plays, and how long

The game keeps anonymous **play statistics**, to see whether people enjoy it: `/play/report` shows how many play and for how long, how many come back on another day, how many start again right after losing, how often they risk one more rock (once the live game has it), on which level people stop, and a line for every player with what happened last.

- **At home** it's open: <http://localhost:8001/play/report>. Practice doesn't count.
- **Online** it needs a password. In the Render dashboard: *Environment*, add `REPORT_PASSWORD` with a long password of your own. Save, then *Manual Deploy* → *Deploy latest commit* as for any new version (saving alone may restart the version that's live). Then open `/play/report` on the game's address and log in with any user name and that password. Without `REPORT_PASSWORD` the page doesn't exist online.
- **Your own games** count too. To stay out of it, switch the statistics off under Options on your devices.

**What's recorded:** a random number the browser makes up when the first level starts, and for each visit: when it began, how long it lasted, phone or computer, language, and for each level how it ended, how long it took, how much of the target was reached and the extra throws. **Not recorded:** names, IP addresses, which browser, what was clicked. The number travels in the body of the request, never in an address, so it doesn't end up in the host's log next to an IP address (the host keeps logs of its own). Save codes don't contain it, so the same person on two devices counts twice.

**The player's say:** the title screen says so before the first game, and *Play statistics (anonymous)* under Options switches it off, which also deletes what was recorded. In a browser that asks websites not to track (Global Privacy Control, Do Not Track), a new player starts with it off. Visits are dropped after a year, or the oldest when there are more than 50,000. If you advertise the game to players in the EU, check first whether this needs their consent rather than a note.

The browser's side is `frontend/src/game/visitLog.ts`; the backend keeps a row per visit (`backend/app/services/visit_service.py`), adds them up (`play_report.py`) and draws the page (`backend/app/play_page.py`).

## Balancing

`frontend/scripts/balance.ts` is a balance simulator. A bot plays real levels (from the backend's level generator) with the real hook code, once per build, and reports how much faster each build earns the level's quota than a plain hook.

```bash
cd backend && source .venv/bin/activate && python -m app.balance_export ../frontend/balance-input.json
```

```bash
cd frontend && npm run balance -- balance-input.json human
```

- `human` (default) aims with a small random error and 0.4 s thinking time per throw; `perfect` aims exactly.
- Builds come from the registers automatically: every live passive (1 stack and max stacks), hook form and trinket, plus a **typical run** that takes one upgrade per level cleared (after a boss, that's the one it buys).
- The report ends with a **difficulty table**: seconds to reach the quota on each level for the plain hook and the typical run. Add `--difficulty-only` to the export to run just those two (fast), and `--levels 1-8 --seeds 16` for a wider sample.
- A missed level counts as 90 s, so `speed` mixes "how fast" with "how often you fail". Check the `missed` column for survival upgrades: time bonuses barely change the speed but halve failed levels (Overtime x3, Hourglass).
- Creatures move on their real paths and the bot leads them; snakes cost time; crystal shards are placed approximately.
- For curving or bouncing hooks the bot also tries a fan of aim angles (bank shots, loops), not just straight at items. It can't see synergies yet (e.g. Serpentine + Black Hole).
- Active enhancements are not simulated yet.
- Add `--ready` to the export to also measure planned enhancements tagged `ready`, before they go live.

**Targets** (speed to quota compared with a plain hook, human mode): one stack of a passive ~1.08–1.15×; hook forms ~1.15–1.30× with a clear identity; trinkets: from ~1.04× (B) to ~1.3× (SS).

**Difficulty target** (human-mode bot, which still plays better than most people): the plain hook passes levels 1–4 in ~30–50 s and then starts failing; a typical run climbs steadily from ~26 s on level 1 to ~55 s on level 10. Each level's abundance is tuned toward that curve with the simulator. Latest run (the 16 pool maps per level): plain hook 25, 36, 38, 44 s on levels 1–4, then failing (4 of 16 at level 5, all 16 by level 9); typical run 25, 29, 31, 34, 38, 42, 45, 49, 51, 53 s, never missing. (Level 5 is measured as a normal level; in the game it's the boss.)

In this bigger, busier world misses are more common, which spreads the `speed` numbers out: passives measure ~1.05–1.20× and hook forms 1.21–1.39×.

**After the rule of 1 more item per pick:** Kraken 1.52 → 1.41× (still the strongest single pick), Black Hole 1.21 → 1.12×, Orbiting Pebbles 1.14 → 1.06×, Magnetic Hook 1.08 → 1.04×; a Magnetron build stays at about 1.4×, also with its limit lowered from 5 items a throw to 4 (its value is mostly in the first few nuggets and the medium gold). The typical run's times barely moved, so the quotas and the seed pool stayed as they were.

**Sandworm, toned down after a playtest:** its homing makes up for a shaky hand, so it was worth more to a person than to this bot, which aims well (aim error 0.04 rad). With an error of 0.08 rad it earned 36% more than the same build without it (Bore Drill 22%). Now it reels 1.5× instead of 2× and turns half as fast: 19% (for the bot that aims well: 27% before, 15% now).

**Kraken, toned down too:** it stayed the strongest single pick (about +45% money, 1.33–1.44×), because it brought two big items home at nearly full speed. Without its extra strength and reeling 15% slower it's worth 20–27% (1.10–1.22×), like the Black Hole and Bore Drill.

**Living hooks squirm.** While you aim, the Sandworm and the Kraken swing a little faster, and the swing surges and slackens (0.8 to 1.5× the usual speed). They never leave the usual arc or turn back early, so everything can still be reached; the moment to fire is just harder to judge. The bot models it as a person would: it decides 0.2 s ahead, going by how fast the hook looks right now. Against a boss they squirm less than half as much, because aiming there is hard enough: at full squirm a Kraken won 61% of its boss fights instead of 81%; calmed down it wins 78%.

**The Sandworm may swallow the lot.** 1 throw in 10 pays nothing: no money, no trinket from a chest, no streaks or bounties (a boss's heart always gets through). In return its share of the other hauls went from 22% to 12%, so it eats as much as before on average. With a typical set of enhancements and an aim error of 0.08 rad (levels 4–12, 16 maps each), money compared with the same set without a hook form:

| | Before | Now |
|---|---|---|
| Sandworm | +23% | +14% |
| Kraken Tentacle | +35% | +20% |

A player who aims very well (0.04 rad) gets next to nothing out of either one now (−5% and +3%): they suit a shaky hand or a busy field.

**Kraken, slower both ways:** it now shoots 25% slower (it went out at full speed) and reels 30% slower (was 15%). In the same measurement that takes it from +20% to +13%; at 40% both ways it would earn less than a plain hook. It wins 70% of its boss fights instead of 78% (96 each, all four bosses); the same build without it wins 89%. (Simulator: `--aim 0.08` sets the shakier hand.)

**Orbiting Pebbles, a ring you notice:** there used to be one pebble, 30 px out. It looked strong on paper (+17% money), but in play it hardly ever brought anything extra: often it caught the very thing you were aiming at, and its slot went to the magnet. A real extra came in about 1 throw in 25 (1 in 11 without a magnet). Now 3 pebbles, 34 px out, leave the target to the hook and have a slot of their own, and "Pebble catch!" says so. With a magnet the ring opens 2 px wider than the magnet reaches (67 px with one level of Magnetic Hook): a ring inside its reach only gets what the magnet can't pull, which is next to nothing in the first levels, before there are gems and creatures. So about 1 throw in 6 brings an extra, with or without a magnet and on every level (aim error 0.08 and 0.13 rad, 120 maps on levels 4-13 and 84 on levels 1-3). That's +26% money on levels 4-13 and +11% on the first three, +22% over a run: a strong S, close to an SS. 2 pebbles in a 36 px ring (1 throw in 8, +18%) hardly caught anything in play, and 3 that reached a little further (1 in 5, +29%) were too strong.

**Black Hole, half the pull:** sucking things in from 35 px made up for almost any miss, so with the shakier hand it was by far the strongest single pick (+50% money). At 18 px it's worth +22% (with a good aim +33% → +20%), like the Bore Drill; its speeds stayed as they were. It wins 75% of its boss fights instead of 84% (96 each).

**Wanderer, a plain bounce:** its free bounce used to turn toward the nearest treasure like Ricochet Hook's, and Gravity Well went on steering after it, so nearly every miss came home with something. Now the hook comes off the wall like a ball and flies dead straight. What the transformation adds on top of its own three members (aim error 0.08 and 0.13 rad):

| Members | Before | A bounce that only takes no aim | Now |
|---|---|---|---|
| Gravity Well, Phase Hook, Serpentine Line (a player who plans bank shots, 64 levels) | +14% | +12% | +8% |
| The same (a player who aims straight at things, 288 levels) | +11% | +8% | +4% |
| Gravity Well, Pinball Claw, Chain Hook (both players) | +4% | +1% | 0% |

The three members of the first set are strong by themselves (+53 to +64% money together). A bounce off the side walls only was worth nothing at all.

**Chronomancer, half speed:** the clock used to stand still while treasure was on its way up, which is a good part of every level. That made it by far the strongest transformation, most of all with a slow hook, whose slow reel then cost nothing. What it adds on top of its own members (aim error 0.08 and 0.13 rad, 32-64 levels each, standard error 3-6 points):

| Build | Stopped | Half speed (now) |
|---|---|---|
| Overtime, Leech Line, Miner's Watch | +30% | +14% |
| Overtime ×2, Leech Line ×2, Hourglass Sand, Time Freeze | +24% | +8% |
| The first set and Buzzer Beater | +33% | +21% |
| The first set and the Kraken Tentacle | +37% | +13% |
| The first set and the Black Hole | +46% | +23% |

For comparison, Tycoon adds about 13% to the first two builds, and Superconductor 11% to its own. Stopping the clock for gems only was worth next to nothing (0 to +2%).

**Black Hole, 3 items:** a playtest found its slow reel not worth it, so it now carries 2 more items than a plain hook instead of 1 (the only pick that may). That takes it from +20% to +31% money (128 levels, aim error 0.08 and 0.13 rad), level with Phoenix (+31%). With Double Hook it carries 4, and the fourth item adds next to nothing.

**Lightning:** measured on top of a typical set of enhancements (aim error 0.08 rad, 60 maps, levels 4–13), money compared with the same set without it:

| | Money |
|---|---|
| Storm in a Bottle | +15% |
| Storm Cloud | +11% |
| Thunderbolt (1 level, used at the start of every level) | +10% |
| Gem Spark | +6% |
| Static Charge | +5% |
| Dynamo | +5% |
| Static Charge, Storm Cloud and Dynamo | +31%, and +46% with Superconductor |
| All five passive ones with Superconductor | +69% (another five good picks, Black Hole among them: +66%) |
| The same and Thunderbolt | +86% |

The first version of Storm Cloud, Dynamo, Thunderbolt and the bottle made treasure worth 50% more where it lay; pulling it in is easier to see and more fun. A pull is worth much more, though, so they had to come less often: a cloud that takes the best treasure under it every 11 s makes +59%, a Dynamo that is full after 15 weight and reaches 300 px +44%, and two Thunderbolts a level +29%.

**Gem Spark and Dynamo, weaker:** nearly all lightning was an S. Gem Spark now jumps 110 px instead of 250 (+16% → +6% money), and Dynamo fills up after 80 weight instead of 40 (+14% → +5%), so both are an A like Static Charge (160 maps, aim error 0.08 and 0.13 rad). In between, 130 px (+10%) and 60 weight (+8%) would still have been an S. The two rows about sets of lightning items above were measured before this.

**Phoenix, worth its fire:** its gold used to lie where the rock had been while the hook was still out, so the hook grabbed the nugget it had just made, turned round, and never got past the first rock. That gold is now too hot to take until the hook is home, and a rock melts into gold of its own size instead of always a small nugget: +22% → +31% money (160 maps, aim error 0.08 and 0.13 rad), an SS next to the Bore Drill (+23%, but easier to aim with and better against bosses).

**Known gaps** (from the latest run):
- Double Hook (0.96×) and Precision (1.06×) are below target and need a redesign rather than new numbers.
- Grab range is worth little to a careful player: a bigger grab range also snags rocks you aim past. A grab range that only applies to treasure would fix Precision, Miner's Lamp and Sharpened Claws.

### Level calibration and the seed pool

After changing items, set pieces or themes, re-tune each level's abundance (repeat once or twice), then rebuild the pool:

```bash
cd backend && python -m app.balance_export ../frontend/tune-input.json --levels 1-10 --seeds 16 --difficulty-only
cd ../frontend && npx vite-node scripts/balance.ts tune-input.json human --per-level tune-results.json
cd ../backend && python -m app.level_pool tune ../frontend/tune-results.json
```

```bash
cd backend && python -m app.level_pool export ../frontend/pool-input.json --candidates 40
cd ../frontend && npx vite-node scripts/balance.ts pool-input.json human --per-level pool-results.json
cd ../backend && python -m app.level_pool select ../frontend/pool-results.json --keep 16
```

`tune` nudges each level's abundance toward its `target_seconds`; `select` keeps the 16 candidate fields per level whose typical-run time is closest to the target, taking themes in turn so every theme gets a share. The pool build takes about 4 minutes.

## Tests

```bash
cd backend && source .venv/bin/activate && pytest
```

The saving tests run on SQLite; set `TEST_DATABASE_URL` to an empty Postgres database to run them on that too.

```bash
cd frontend && npm test
```

Production build of the frontend: `npm run build` (type-checks, then bundles to `dist/`).
