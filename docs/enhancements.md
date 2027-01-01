# Enhancement & trinket catalog

Generated from `backend/app/data/enhancements.json` and `trinkets.json` by `python -m app.registers --markdown ../docs/enhancements.md`. Edit the JSON, then regenerate.

80 live and 106 planned enhancements; 48 are game changers. Grade: how strong a live item is (B, A, S, SS); the stronger, the rarer. Offer: `L3+` = offered from level 3.

## Game changers

Ideas that change how the game plays, not just its numbers.

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Sandworm | S | live | hook form | 1 | Your hook becomes a giant sandworm: shoots 2.5x faster, reels 1.5x faster and bends toward treasure. But it squirms while you aim, eats 12% of every haul, and 1 throw in 10 it swallows the lot | L3+ | 钩子形态（每局只能有一种）。homing = 每秒最多转 0.25 弧度，只追前方 ±20° 内的金子/宝石/宝箱。Playtest: too strong at 2x reel and homing 0.5 (+36% money for a bot that aims like a person; Bore Drill +22%). Now +19%. The homing is nearly all of its worth: without it, +1%. Later: squirm (harder to aim) and swallow_chance (a whole throw lost), with loot_eaten 0.22 -> 0.12 so it eats as much as before on average: +23% -> +14% |
| Kraken Tentacle | A | live | hook form | 1 | Your hook becomes a tentacle: grabs everything in its path, up to 2 items of any size (rocks too), and once a throw lashes out to snatch a small item up to 12 px away. But it squirms while you aim, shoots 25% slower and reels 30% slower | L3+ | 钩子形态。抓到任何大小的物品都继续前进，直到抓满 2 个（有 Double Hook 时 3 个）。Was the strongest single pick (about +45% money with strength +1 and full reel speed); then +20% to +27%, like the Black Hole and Bore Drill. Later: squirm (harder to aim), +35% -> +20% in the same measurement; then slower both ways (shoot 0 -> -25%, reel -15% -> -30%), +20% -> +13% |
| Black Hole | SS | live | hook form | 1 | Your hook becomes a tiny black hole: everything within 18 px is sucked in (rocks too, up to 3 items), but it shoots 45% slower and reels 20% slower | L4+ | 钩子形态。吸力不挑：石头也会被吸进来（代价）。不吸炸药桶，太重的物品也吸不动。和 Double Hook 叠加容量。The pull makes up for a shaky hand: at 35 px it was the strongest single pick (+50% money with an aim error of 0.08 rad); at 18 px +22%. Carries 2 more items, the one exception to the rule of 1 more per pick: it pays with slow shots and a slow reel |
| Bore Drill | SS | live | hook form | 1 | Your hook becomes a drill: tears straight through rocks and keeps going (shredded rocks earn nothing) | L3+ | 钩子形态。碰到石头（包括巨石）直接粉碎，不给钱，钩子继续前进；后端 /drill 接口验证 |
| Midas Claw | SS | live | hook form | 1 | Everything the claw touches turns to gold: rocks are worth as much as gold of the same weight, but critical hits are disabled | L4+ | 钩子形态。Rocks pay $24 per unit of weight (small $72, large $216, boulder $480; boulders still need Heavy Duty). Tuned with the simulator ($50 at launch)。整局禁用暴击；持有时不再出现暴击类升级 |
| Phoenix | SS | live | hook form | 1 | Your hook becomes a phoenix: it burns straight through rocks and melts them into gold for later throws (the bigger the rock, the bigger the gold), but reels 15% slower | L4+ | What a rock melts into is in minerals.json (melts_into): small rock $50, large $150, boulder $400. The gold is too hot to take until the hook is home, or the same throw would grab it and never get past the first rock. +31% money (it was +22% with a small nugget from every rock). Bore Drill keeps full reel speed. What a boss is made of leaves a small nugget. |
| Ricochet Hook | S | live | passive | 1 | The hook bounces off the side and bottom walls once instead of stopping, and the bounce aims it at the nearest treasure | L2+ | Needs: wall reflection in Hook (angle mirror at x=0/x=width). Balance: no stat change; value is reach (corners behind rocks). Watch for infinite bounce paths. Live. Simulated: 1.04x. |
| Twin Hooks |  | planned | passive | 1 | A second winch: fire one hook while the other is still reeling in | L5+ | Needs: two Hook instances, second fire key, HUD for both. Balance: up to ~1.8x throughput, so both hooks reel 25% slower and it is offered from level 5, rarely. |
| Mirror Hook |  | planned | passive | 1 | Every throw also fires a ghost hook mirrored across the middle; it grabs too | L4+ | Needs: ghost Hook mirrored on angle; both deliver. Balance: ghost grabs only small and medium items, or this doubles income. |
| Echo Throw |  | planned | passive | 1 | 3 seconds after each throw, a ghost hook repeats it at the same angle | L4+ | Needs: ghost replay of the last throw angle. Balance: ghost reels 40% slower and cannot grab gems. |
| Gold Fever |  | planned | passive | 1 | Every gold item in a row adds +10% value (no cap); bringing back a rock or nothing resets the streak | L2+ | Needs: streak counter in the backend run state. Balance: uncapped, so a perfect run snowballs; reset on any non-gold haul is the brake. Simulate with a streak-aware bot. |
| Treasure Map | B | live | passive | 1 | A heavy Golden Idol lies buried near the bottom of every level, worth a quarter of that level's quota. Watch for its glint | L2+ | Balance: weight 10, so it takes a while to reel; worth 1.5 to 2 large nuggets. Scales with the quota so it never goes stale. Not on boss levels. Live (the simulator does not model it). |
| Philosopher's Stone |  | planned | passive | 1 | Diamonds are worth $2000, but gold is worth 25% less | L3+ | Needs: per-category value effects. Balance: diamonds are rare (~1 per level from level 2), so this is a gamble build; pair with Diamond Dust. |
| Specialist |  | planned | passive | 1 | Pick a kind (gold, gems or chests) when you take this: it is worth +60%, everything else -20% | L2+ | Needs: a choice prompt on pick + per-category value effects. Balance: gold specialist is the safe pick (~1.2x); gems/chests are high-variance. |
| Time Is Money |  | planned | passive | 1 | Once you reach the target you can end the level early and get $25 for every second left | L2+ | Needs: 'End level' button + backend payout for remaining time. Balance: makes fast play pay; at 30 s left it is +$750. Cap at $25/s and tune with the human bot. |
| Speed Run |  | planned | passive | 1 | Levels last 35 seconds, but targets are 30% lower and items are worth 15% more | L2+ | Needs: time_bonus can go negative + target_mult. Balance: tighter, faster levels; makes time upgrades matter. Simulate in human mode first. |
| Blood Pact |  | planned | passive | 1 | All items are worth +50%, but every level lasts only 40 seconds | L3+ | Needs: negative time_bonus. Balance: plain hook reaches quota at ~23 s in human mode, so this is strong today; becomes risky once levels are harder. |
| Glass Cannon |  | planned | passive | 1 | Critical hit chance +25% and crits pay x3, but items that don't crit are worth 30% less | L3+ | Needs: crit multiplier + non-crit penalty. Balance: break-even at ~23% total crit; Lucky Strike/Ruby builds make it great. |
| Greed |  | planned | passive | 1 | Targets are 30% higher, but items are worth 45% more and every chest holds a trinket | L3+ | Needs: target_mult + chest override. Balance: net value ~+11% with more trinkets; risky early. |
| Loan Shark |  | planned | passive | 1 | Get $800 right now; the next 3 targets are 20% higher | L2+ | Needs: one-time money + temporary target_mult. Balance: $800 vs ~+20% of three quotas; good on level 2-3, bad later. Must be taken before a level, not mid-run. |
| Hardcore Miner |  | planned | passive | 1 | No more upgrade choices after this one, but items are worth +15% more every level, permanently | L2+ | Needs: disable offers + growing value_mult. Balance: +15%/level compounds past most builds by level 8; a bold early pick. |
| Excavator |  | planned | passive | 1 | Items slowly rise toward the surface during a level (5 px per second) | L3+ | Needs: moving items (frontend) + backend position sync on collect. Balance: late in a level everything is close; ~1.2x. Big change to how a level plays out. |
| Living Gold |  | planned | passive | 1 | Some gold nuggets come alive and wander slowly; living gold is worth double | L3+ | Needs: moving items + 'alive' flag. Balance: moving targets are harder; double value compensates. Fun, not efficient. |
| Deep Shaft |  | planned | passive | 1 | Levels are twice as deep and the camera follows the hook down; deeper items are worth up to +80% | L4+ | Needs: scrolling camera, taller generation, depth-based value. Balance: longer throws for bigger hauls; rework the time limit. |
| Night Shift |  | planned | passive | 1 | Levels go dark: you only see a lantern circle around the hook, but everything is worth +40% | L3+ | Needs: darkness mask + lantern light. Balance: memory and planning matter; value bonus pays for the blindness. |
| Magnetic Field |  | planned | passive | 1 | Magnetic Hook works on all gold, not just small nuggets, but its range is halved | L3+ | Needs: magnet category filter. Requires Magnetic Hook to be offered. Balance: big gold sticking mid-throw is heavy; tune with the simulator. |
| Black Market |  | planned | passive | 1 | After every level, a trader offers one trinket for sale; you pay with money from your total | L2+ | Needs: shop screen + spending money (targets are cumulative, so spending is a real risk). Balance: price ~40% of next quota; the classic shop, roguelite style. |
| Upgrade Fusion |  | planned | passive | 1 | Two maxed-out upgrades can be fused into a legendary version (e.g. Quick Reel x5 -> Lightning Reel) | L5+ | Needs: fusion recipes + legendary entries. Balance: each fused version ~1.5x the pair; late-game goal. |
| Choose Your Path |  | planned | passive | 1 | After each level, pick the next one: Rich Vein (more gold, higher target), Rock Garden (rocks + TNT, lower target) or Gem Cave (few gems, normal target) | L2+ | Needs: level-type parameters in generation + a choice screen. Balance: each path should expect the same money/target ratio with different variance. |
| Combo Meter |  | planned | passive | 1 | Bring hauls back within 2 seconds of each other to build a combo: x1.1, x1.2, ... up to x1.5 | L2+ | Needs: combo timer (frontend timing, backend checks plausibility). Balance: rewards fast light throws; pairs with Quick Reel and Magnetic Hook. Cap at x1.5. |
| Golden Hour |  | planned | passive | 1 | Once per run, turn on Golden Hour at the start of a level: that whole level pays x2 | L3+ | Needs: a once-per-run toggle on the level start screen. Balance: worth about one extra level; the decision of when to use it is the fun. |
| Pickpocket Bird |  | planned | passive | 1 | Every 15 seconds a bird flies across the sky carrying a gem; hook it for $400 | L3+ | Needs: flying target above the ground line + hook can aim upward a little. Balance: a skill shot; ~+$800 per level if you hit them all. |
| Treasure Goblin |  | planned | passive | 1 | A goblin runs through the field with a sack; hook it to make it drop 4 gold nuggets | L3+ | Needs: moving creature + drop spawn. Balance: once per level, ~+$300 and a fun chase. |
| Mole Companion | S | live | passive | 1 | A tame mole fetches the nearest small nugget every 10 seconds |  | Balance: ~5 small nuggets a level ($250), 10 with Beastmaster. Doesn't count as a haul (no crits, streaks or Lucky Seven). Live (the simulator does not model it). |
| Harpoon Gun | S | live | active, 2/level | 1 | Load a harpoon and aim it yourself, with the mouse or a finger: it flies fast and dead straight, right through rocks | L3+ | It stays loaded until you shoot, and the clock keeps running. It passes through what a Phase Hook passes through, so in a boss fight it still catches plates and TNT. It lifts no more than the hook does. |
| Boomerang Line |  | planned | passive | 1 | The hook flies 30% faster in a big loop back toward the surface, grabbing as it goes (up to 2 items of any size), then snaps straight home | L2+ | Needs: curved hook path (angle drifts over the throw, then a return arc) and a grab on the return leg. Balance: ~1.25x; the curve makes aiming harder, which is the cost. Was live (simulated: 1.28x), set aside after playtests: you can't tell whether it will curl left or right, and it can't reach some of the ground. It still works in the game: before it goes live again it needs a clear direction and a way to every item. |
| Forked Line |  | planned | passive | 1 | At full reach the hook splits into two prongs that sweep 40° outward and come back together | L3+ | Needs: two tips after the split; each grabs one item. Balance: misses become near-hits; ~1.2x. |
| Pinball Claw | B | live | passive | 1 | The hook bounces off TNT barrels (setting them off) and snakes, up to 3 times per throw, and every bounce aims it at the nearest treasure | L3+ | Reflects the throw off the obstacle's surface. Rocks used to bounce it too; playtest: they shouldn't, so now they're grabbed as usual (as are a boss's plates and stones: bouncing off those made bosses unbeatable). Barrels blow up when bumped: without TNT the Rock Snake was nearly unbeatable with this claw. Live. |
| Phase Hook | SS | live | passive | 1 | The hook passes through rocks, snakes and barrels as if they weren't there; it still grabs treasure (and a boss's plates and TNT) | L4+ | Needs: collision filter by category. Conflicts with Bore Drill (pick one). Balance: removes the obstacle game; rare and from level 4. Live. Simulated: 1.31x. |
| Static Charge | A | live | passive | 1 | Each grab stores a charge; at 5 charges your next throw unleashes lightning that pulls the nearest treasure onto the hook | L2+ | Balance: one extra treasure every 5 grabs (it pulled 3 before the +1 rule); the HUD shows the charge. Live (the simulator does not model it). |
| Greedy Gut | A | live | passive | 1 | Every haul worth $400 or more permanently adds +1% to all values for the rest of the run (up to +25%) | L2+ | Balance: weak early, can reach +30% by level 8; a snowball pick. Live (the simulator does not model it). |
| Prospector Bat |  | planned | passive | 1 | A bat roosts on the winch and every 6 seconds flies down to fetch the nearest small item | L2+ | Needs: familiar AI + backend collect by familiar. Balance: ~10 small items per level (~$500). |
| Underground River |  | planned | passive | 1 | A river flows across the middle of every level: items in it drift and bob, and the hook moves 30% faster through the water | L3+ | Needs: river band in generation + drifting items + hook speed zone. Balance: changes every level's layout. |
| Pact of Hunger |  | planned | passive | 1 | You can own two hook forms at once and they merge, but every level is 8 seconds shorter | L3+ | Needs: allow 2 forms + merged visuals. The headline pact: hybrid hook forms are the payoff. Balance: hybrids should feel broken; 8 s is ~13% of a level. |
| Pact of Glass |  | planned | passive | 1 | All items are worth 60% more, but every rock you bring back costs $150 | L3+ | Needs: negative rock value. Balance: precision play pays; Kraken/Black Hole builds suffer. |
| Pact of the Deep |  | planned | passive | 1 | The bottom quarter of the field becomes the Deep: items there are worth double, but the hook reels 40% slower through it | L3+ | Needs: depth zone for value and reel speed. Balance: makes the bottom of the map a real decision. |
| Pact of Ash |  | planned | passive | 1 | TNT barrels appear 3 times as often and every explosion pays $20 for each thing it destroys, but blasts now destroy gold too | L3+ | Needs: blast destroys all categories + payout. Balance: chaos; blasting near gold is now a real choice. |
| Vault Key |  | planned | charm | 1 | Your next level is a bonus vault: no rocks or snakes, double treasure, but only 30 seconds |  | Needs: special level type. Balance: a burst of money; the 30 s keeps it honest. |

## Live in the game

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Quick Reel | A | live | passive | 5 | Reel speed +25% |  |  |
| Magnetic Hook | A | live | passive | 3 | Small gold near the hook sticks to it (65 px, 1 item a throw per level; magnets reach 80 px at most) |  |  |
| Heavy Duty | A | live | passive | 1 | Lift extra-heavy items; heavy loads slow you less |  |  |
| Double Hook | A | live | passive | 1 | Grab two small items in one throw |  |  |
| Precision | S | live | passive | 3 | Hook shoots 5% slower, but grabs from much further |  |  |
| Lucky Strike | A | live | passive | 3 | Critical hit chance +10% |  | 和红宝石、Lucky Charm 叠加 |
| Overtime | A | live | passive | 3 | Every level lasts 5 seconds longer |  | 从下一关开始生效 |
| Midas Touch | A | live | passive | 3 | All items are worth 10% more |  | 先乘价值加成，再算暴击和 Gold Rush |
| Steady Hands | B | live | passive | 2 | The hook swings 15% slower through the middle, so it's easier to aim |  | The swing gets more even first, which costs no time (it makes up for it at the ends); only what that can't do makes it slower altogether. A hook that is simply slower earns less: the wait costs more than the better aim brings in, which is also why there is no level 3. |
| Demolition Expert | B | live | passive | 1 | Explosions are 25% bigger, and every rock they destroy pays its value |  | Balance: rocks pay $20 to $150, so TNT next to a boulder is a payday. Live (the simulator does not model it). |
| Interest | A | live | passive | 2 | At the end of every level you pass, earn 5% interest on your money (on up to $8,000) |  | Balance: at most $400 a level per stack. Live (the simulator does not model it). |
| Dynamite | B | live | active, 1/level | 3 | Blow up whatever the hook is carrying and reel back at full speed |  | 经典炸药：抓到石头后用来丢掉。每关可用次数 = charges × 层数 |
| Time Freeze | A | live | active, 1/level | 1 | Add 10 seconds to the level timer |  |  |
| Turbo Reel | B | live | active, 2/level | 2 | Reel speed x2 for 5 seconds |  | 适合抓到大金块后使用 |
| Gold Rush | A | live | active, 1/level | 1 | The next 3 items you bring back are worth double |  | 按个数而不是秒数，规则由后端决定。和暴击同时触发时相乘（x4） |
| Detonator | B | live | active, 1/level | 2 | Explode at the hook tip, destroying rocks within 100 px |  | 复用炸药桶的爆炸规则（只炸石头） |
| Lead Line | SS | live | passive | 1 | While you aim, a dotted line shows where the throw will go, curves and wall bounces included |  | Live. Aim help, no stats: the simulator's bot already knows where it aims, so it can't measure this one. Used to come free with Ricochet, Boomerang and Serpentine; those hooks gain the most from it. |
| Momentum | A | live | passive | 1 | Every throw that brings something back makes the reel 10% faster, up to twice as fast. An empty hook starts it over |  | The frontend keeps count: an empty hook ends the streak, a throw that set off TNT or broke something leaves it as it is, and every level starts from zero. Balance: +8.5% money (160 maps); +7% a throw up to +70% brings +5%. The bot comes back empty on 1 throw in 7. |
| Safety Net | B | live | passive | 1 | With nothing on it, the hook springs back three times as fast |  | Helps misses, snake bites, barrels and rocks that are too heavy; more useful for people than for a bot that never misses. |
| Bounty Board | B | live | passive | 2 | Every level, one treasure has a bounty on it: bring it back for $300 extra |  | Balance: +$300 a level is ~15% of an early quota and fades later; the second stack keeps it useful. Live (the simulator does not model it). |
| Mixed Bag | A | live | passive | 1 | Three different kinds of things in a row pay an extra $150: gold, gems, rocks, chests, pots, creatures |  | A kind that's already in the bag starts it over from the first thing after it. Carries over to the next level. |
| Lucky Seven | S | live | passive | 1 | Every 7th item you bring back pays triple, with its bounty and any other bonus |  | Balance: x3 on 1 item in 7 is about +28% if you don't plan for it, more if you save the best for 7. Its bonuses are tripled too (a $300 bounty pays $900). Was x7 (+86%), far too strong. Grade S by decision, not by its points (28): money only, no help with aiming or bosses, and the best of it takes a good shot on the 7th. Live (the simulator does not model it). |
| Rush Hour | B | live | passive | 1 | In the last 10 seconds of a level, everything you bring back is worth 50% more |  | The frontend keeps the clock and reports the time left with each haul. Balance: ~+8%. Live (the simulator does not model it). |
| Buzzer Beater | S | live | passive | 1 | Everything you bring back in the last 10 seconds of a level pays double |  | Twice what the item would have paid, critical hits and Rush Hour included; bonuses such as a bounty stay as they are. Balance: +15% (Rush Hour: +7%). |
| Hourglass Sand | S | live | passive | 2 | Every rock you bring back adds 1.5 seconds to the clock |  | Balance: makes rocks less bad, never better than treasure (a large rock takes longer to reel than it gives). Live (the simulator does not model it). |
| Gambler's Coin | A | live | passive | 1 | A coin is flipped for everything you bring back: heads pays 50% more, tails 30% less |  | +10% on average. The flip is seeded per item. |
| Sandstone | A | live | passive | 1 | Rocks are a quarter smaller and only half as heavy, and still worth the same |  | Applied when a level starts. What a boss is made of gets lighter but not smaller (its armour stays tight). Fewer blocked shots, quicker rocks, and boulders that can be lifted sooner. |
| Pack Mule | A | live | passive | 1 | A mule helps at the winch: the first 3 heavy loads of every level come up at full speed |  | Heavy: more than 5 of weight on the hook when it turns around. Twice as many loads for a Beastmaster. |
| Handbrake | B | live | active, 2/level | 2 | Slow the swing to a crawl until your next throw, to line up the perfect shot |  | Lasts until you throw, however long you take. Big Gus's belt stops dead: its front 2 pieces fly off (`fling`), and it stands still until the hook is home again. |
| Smelter | A | live | active, 2/level | 2 | Smelt the rocks on your hook: they turn into gold of the same weight |  | Balance: a large rock becomes worth $360, a boulder $800 (needs Heavy Duty). A targeted, temporary Midas Claw. |
| Pickaxe Throw | B | live | active, 2/level | 2 | Throw your pickaxe where the hook points: it smashes the first rock it hits and knocks a small nugget loose |  | The frontend finds the rock, the backend checks it is one. Balance: clears a path; Bore Drill lite. |
| Special Delivery | B | live | active, 1/level | 2 | Toss 3 powder kegs next to the biggest rocks. Your hook flies through the blast, and each rock it breaks leaves gold: the bigger, the more |  | Counts toward Demolitionist, which makes the blasts bigger and adds 2 nuggets to each; Demolition Expert pays for the rocks on top. Unlike a TNT barrel, a keg doesn't stop the hook: aim through it at the treasure behind the rocks. In a boss fight 2 kegs land next to the boss. |
| Serpentine Line | A | live | passive | 1 | The hook snakes along a wave, sweeping a band about 90 px wide, and flies 25% faster to make up for the longer path. Against a boss it flies almost straight |  | Needs: sine offset across the throw direction. Balance: a wide band is great with anything that triggers on contact. Live. The weave alone left gaps on the aim line (42% of small nuggets aimed at were missed), so it also snaps at treasure on the line you aimed along. Simulated: 1.05x (was 0.95x). In a boss fight the frontend shrinks the wave to 0.25 (hookParams.ts, BOSS_WAVE): a playtest found bosses hard with it, and a bot in the real game hit something it didn't aim at with 30% of its throws at the golem (now 7%; a plain hook 1%). |
| Orbiting Pebbles | S | live | passive | 1 | 3 pebbles circle the hook. When one of them touches a small item beside your path, you get it as an extra (1 a throw) |  | Live. Balance: the ring is 34 px wide, or 2 px wider than a magnet reaches (inside its reach, the magnet takes everything first), and leaves what the hook is about to hit to the hook. It catches something in about 1 throw in 6, with or without a magnet: +26% money on levels 4-13, +11% on levels 1-3. 2 pebbles at 36 px: 1 in 8, +18%, too weak in play. Its item has a slot of its own, except in a Magnetron. |
| Chain Hook | A | live | passive | 1 | After grabbing something, the hook has a 20% chance to leap to the nearest item within 90 px and grab that too |  | Needs: a second grab target chosen after the first. Balance: rocks count too, so it is double-edged. Leaping every time was too strong in play, so it became a coin flip; still too strong, so now 1 in 5. A Black Hole sucks things in before the hook touches them, so there is nothing to leap from: not offered with it. Live. |
| Gravity Well | SS | live | passive | 1 | The hook's path bends gently toward the heaviest liftable item within 150 px, and heavy loads reel in faster (strength +1.5) |  | Needs: homing that weights targets by weight, not by angle. Balance: steers you into slow hauls on purpose. Live. Simulated: 1.09x. |
| Blasting Cap | B | live | passive | 1 | Every grab sets off a small blast (45 px) that destroys rocks around the grabbed item |  | Balance: steady field clearing. Live (the simulator does not model it). |
| Lodestone Core | B | live | passive | 1 | While reeling in, the grabbed item pulls one small nugget within 30 px onto it each throw |  | Was 50 px and unlimited: with Magnetron it snowballed (every carried item became a magnet). Now 1 item a throw, shared with the magnet limit. |
| Alchemist's Touch | A | live | passive | 1 | Gold nuggets you grab may change: 15% become a gem worth 3x, and an equal 15% turn to stone (worth a rock) |  | A gamble: expected gold value +17% (was +30% with no downside). Stone counts as a rock: breaks Hot Streak, feeds Scrap Baron and Mimic Pup, and Midas Claw prices it. Live (the simulator does not model it). |
| Echo Grab | B | live | passive | 1 | When you grab something precious (a gem, a chest, or a find worth $500 or more), there's a 25% chance it leaves a copy behind |  | Live. Used to be 12% of all grabs, rocks and small nuggets included, whose copies weren't worth a throw. Simulator: +6% money (12% would be +2%). |
| Leech Line | S | live | passive | 2 | Every treasure you grab adds 0.6 seconds to the clock |  | Balance: ~+8 s per level for an active player; survival, not speed. Live (the simulator does not model it). |
| Gem Spark | A | live | passive | 1 | Grabbing a gem sends lightning to the nearest other gem within 110 px, and it comes along (1 a throw) | L3+ | Counts toward Superconductor. It was called Chain Lightning (saved runs still know it by that id), but that's what Superconductor does. The frontend picks the gem. Balance: +6% money at 110 px; it was +16% (an S) at 250 px. The shards of a crystal lie close enough. |
| Storm Cloud | S | live | passive | 1 | A little storm cloud drifts over the mine. Every 20 seconds its lightning strikes the first treasure below it and pulls it onto your hook | L2+ | Counts toward Superconductor. The highest treasure within 170 px to either side of it. Ready while the hook is home, it holds back until the next throw. The frontend picks the treasure. |
| Dynamo | A | live | passive | 1 | Reeling in makes electricity, and heavy loads (rocks too) make more. When it's full, your next grab sends lightning down the rope that pulls in the most valuable treasure within 200 px |  | Counts toward Superconductor. Balance: +5% money; it was +14% (an S) when 40 weight filled it. Full after 80 weight (a small nugget is 1, a large rock 9, a boulder 20). With no treasure around the hook it stays full and waits for a better grab. |
| Thunderbolt | A | live | active, 1/level | 2 | Lightning shoots out where the hook points: rocks in its way burst, and the first treasure it reaches flies straight up to you |  | Counts toward Superconductor. The frontend finds what's in the way, the backend checks it. It passes over TNT and whatever is too heavy, bursts a boss's armour like any rock, and stops at its heart. The treasure is a haul of its own. |
| Prism Claw | B | live | passive | 1 | Grabbing a gem makes the 3 nearest gold nuggets shimmer: they're worth +50% this level |  | Balance: rewards gem-first routes. Live (the simulator does not model it). |
| Coin Fountain | B | live | passive | 1 | Every 5th haul sprays 5 small gold nuggets back into the field near the surface |  | Balance: ~+$250 per fountain, and they land in easy reach. Live (the simulator does not model it). |
| Hot Streak | B | live | passive | 1 | Three treasure hauls in a row make your next throw reel at triple speed |  | Balance: rewards accurate players; resets on any rock or miss. Live (the simulator does not model it). |
| Tithe Shrine | B | live | passive | 1 | 10% of every haul goes to a shrine; at the end of the level, if it holds $500 or more, it gives you a random trinket (the money is spent) |  | Balance: trades ~10% income for a trinket every level or two. Live (the simulator does not model it). |
| Crit Cascade | B | live | passive | 1 | A critical hit gives your active enhancement one more use |  | Balance: only good with crit and actives; the bridge between them. Live (the simulator does not model it). |
| Knockout Coin | B | live | passive | 1 | Hauls worth $300 or more fling a coin that knocks the nearest rock to the winch out of the field |  | Balance: a slow, steady field cleaner tied to good play. Live (the simulator does not model it). |
| Pebble the Golem | B | live | passive | 1 | A little stone golem walks the surface: every 10 seconds it stomps the rock nearest the surface to pieces, leaving a small nugget |  | Balance: ~5 rocks a level become nuggets. It stomps what a boss is made of too, when that is nearest. Live (the simulator does not model it). |
| Mole Sapper | A | live | passive | 1 | Every 8 seconds a mole with a shovel digs out your most valuable treasure and pushes it 120 px closer to the winch |  | Straight toward the winch, so you still aim where you aimed; past a rock if there is one in the way. Goes on to the next treasure once one lies close (230 px). Creatures, and what the hook can't lift, are left alone; it rests in boss fights. |
| Magpie | B | live | passive | 1 | Come back with nothing on the hook, and a magpie fetches the small nugget nearest to where you missed |  | Counts toward Beastmaster (it then fetches two). Pays like the mole: not a haul. |
| Mimic Pup | S | live | passive | 1 | A tiny chest mimic lives at the winch: every 3 rocks you bring back, it coughs up a golden chest roll (trinket or gold) |  | Balance: rocks become a currency. Live (the simulator does not model it). |
| Gold Rain Totem | B | live | passive | 1 | Every 20 seconds, 2 small gold nuggets fall from the sky and settle into the field |  | Balance: ~+$300 per level. Live (the simulator does not model it). |
| Golden Soil | B | live | passive | 1 | Every 12 seconds the small nugget nearest the surface grows one size, and goes on growing until you bring it home |  | $50, $150, $400. Only where there's room for it, so nothing ends up on top of anything else. Rests in boss fights. |
| Lucky Dip | B | live | active, 1/level | 1 | Everything in the ground goes into the draw, a rock as likely as a diamond. The winner flies straight up to you, however heavy |  | Once per level (once per run at first: that was less than 1% of a run's money). A crit with Crit Cascade gives another draw. TNT goes off and a crystal shatters where it lies; a snake is thrown away unless you have the Snake Charmer. In a boss fight the boss's stones are in the draw, the boss itself isn't. The game holds its breath while the light jumps from one thing to the next. |
| Seismograph | B | live | active, 1/level | 2 | Shake the ground: treasure rises toward you, and rocks sink. Even a boss loses its footing |  | Everything moves as far as there's room, so nothing ends up on top of anything else; creatures, and what's on the hook, stay where they are. In a boss fight the boss loses its footing for 5 seconds: it stands still and doesn't attack. |
| Crystal Garden | B | live | passive | 1 | When you collect a crystal's last shard, a new cluster grows somewhere else (once per crystal) |  | Balance: crystals pay ~1.5x over a level. Live (the simulator does not model it). |
| Snake Charmer | B | live | passive | 1 | Snakes don't bite you any more: hook them and sell them for $80 |  | Balance: removes a danger and adds a little income; double with Beastmaster. Live (the simulator does not model it). |
| Deep Diver | A | live | passive | 1 | Whatever you bring up from the lowest third of the ground is worth 30% more |  | Below a faint line in the ground. Not on boss levels. |
| Pact of Echoes | B | live | passive | 1 | After every level, you choose from 4 enhancements instead of 3 |  | Live. It was going to cost something (a random passive asleep every level), but you couldn't see what you'd lost. The first 3 cards are the ones you'd have had anyway. An investment: worth about +10 points by the end if you take it in the first levels, next to nothing late. The market after a boss still sells one. |
| Family Heirloom | S | live | passive | 1 | Every level you finish without using an active adds +5% to all values for the rest of the run (up to +30%) |  | Balance: an anti-synergy with actives, on purpose. Live (the simulator does not model it). |
| Jackpot Bell | B | live | passive | 1 | If a single throw brings back 3 or more items, the bell rings and the whole haul is worth 50% more |  | Balance: only multi-grab builds trigger it; that's the point. +50% (it was double, which was +45% to +82% money for the builds that ring it often). Live (the simulator does not model it). |
| Scrap Baron | A | live | passive | 1 | Rocks you bring back are melted into scrap: every 5 scrap pays $250 and adds +1% to all values |  | Balance: turns rocks from junk into a slow-burn investment. Live (the simulator does not model it). |

## Planned: payload

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Frost Claw |  | planned | passive | 1 | Grabbing anything freezes creatures within 150 px for 4 seconds; a frozen snake can be hooked safely and sells as snake skin ($60) |  | Needs: creature freeze state (frontend motion pause + backend flag so a frozen snake is collectable). Balance: turns the creature layer into an opportunity. |

## Planned: trigger

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Treasure Sense |  | planned | passive | 1 | Collecting a gem pulls every other gem on the field 40 px toward the surface |  | Needs: move items + backend position sync. Balance: gems get easier as the level goes on. |
| Mirror Nugget |  | planned | passive | 1 | Each level, one gold nugget is a Mirror Nugget: collecting it duplicates the next item you collect |  | Needs: marked item + one-shot duplicate. Balance: route around a big haul. |

## Planned: familiar

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Lucky Ferret |  | planned | passive | 1 | A ferret chases the nearest creature underground; whatever it touches is stunned for 5 seconds |  | Needs: familiar pathing + creature stun. Balance: makes moving treasure catchable. |
| Firefly Swarm |  | planned | passive | 1 | Fireflies hover over the 3 most valuable items on screen and slowly lift them (10 px per second) |  | Needs: familiar visuals + slow item move. Balance: information plus a gentle lift. |

## Planned: pact

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Pact of Shadows |  | planned | passive | 1 | For the first 5 seconds of every level the field is hidden (only shapes show); everything is worth 30% more | L3+ | Needs: level-start mask. Balance: memory and patience; a modest price for +30%. |

## Planned: charm

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Reroll Die |  | planned | charm | 1 | Reroll the upgrade choices once |  | Needs: charm slot + reroll on the upgrade screen. Balance: pure agency. |
| Sand of Time |  | planned | charm | 1 | Rewind the last 6 seconds: time, money and the field go back |  | Needs: backend snapshots every second (run state is serializable, so this is feasible). Balance: undo a disaster once. |
| Horseshoe |  | planned | charm | 1 | Your next 5 hauls are guaranteed critical hits |  | Needs: crit override counter. Balance: aim it at a big-gold sequence. |
| Strange Compass |  | planned | charm | 1 | Shows the value of every item this level, including what is inside chests and pots |  | Needs: value labels (shared with X-Ray). Balance: information only. |

## Planned: hook

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Fast Hands |  | planned | passive | 3 | Hook shoots 20% faster |  | Needs: nothing. Balance: target ~1.08x per stack. Simulated: +15% measured 1.05x; +20% measures 1.08x. Ready to go live. |
| Heavy Lifter |  | planned | passive | 2 | Heavy loads slow you down less (strength +1) |  | Needs: nothing. Balance: simulated 1.11x per stack (same as the Iron Winch trinket); keep stacks at 2. |
| Sharpened Claws |  | planned | passive | 3 | Grab from 6 px further, critical hit chance +6% |  | Needs: nothing. Balance: target ~1.06x. Simulated: grab range alone is worth ~nothing to a careful player (Precision, Miner's Lamp too), so crit carries it: 3% measured 0.98x, 6% measured 1.01x (+6% money). Finding: a bigger grab range also snags rocks you aim past, which cancels its benefit. Rework idea: grab range that only applies to treasure. |
| Gilded Chain |  | planned | passive | 2 | Reel speed +8%, all items worth 6% more |  | Needs: nothing. Balance: target ~1.12x; simulated 1.11x. Ready to go live. |
| Wide Arc |  | planned | passive | 1 | The hook swings out to 80° instead of 70°, reaching the far corners |  | Needs: new hook effect max_angle_bonus. Balance: tiny; pairs with Ricochet. |
| Featherweight |  | planned | passive | 1 | Small items no longer slow the reel at all |  | Needs: per-size weight override. Balance: target ~1.06x; synergy with Double Hook and Magnetic Hook. |
| Barbed Winch |  | planned | passive | 2 | Items heavier than 5 reel in 25% faster |  | Needs: conditional reel bonus by weight. Balance: counterpart to Featherweight, target ~1.10x. |
| Slingshot |  | planned | passive | 1 | The first throw of every level shoots and reels 3x faster |  | Needs: per-level first-throw flag. Balance: worth one big gold per level, ~1.04x; flavor pick. |
| Spare Parts |  | planned | passive | 1 | After an empty throw, your next throw reels 30% faster |  | Needs: one-throw buff. Balance: consolation prize; stack with Safety Net. |
| Cushioned Claw |  | planned | passive | 1 | Items too heavy to lift are dragged 60 px closer instead of nothing |  | Needs: item move + backend position update. Balance: makes giant items reachable later without Heavy Duty. |
| Undertow |  | planned | passive | 1 | Items the hook passes within 30 px of are pulled 20 px toward you |  | Needs: item move + backend position update. Balance: slow field improvement over a level. |
| Grapple Line |  | planned | passive | 1 | The hook can grab items behind the first one it touches (it pierces one item) |  | Needs: pierce-1 rule in Hook. Balance: overlaps Bore Drill; keep it to one pierce and no rocks. |
| Early Bird |  | planned | passive | 1 | For the first 10 seconds of a level, reel speed +50% |  | Needs: time-window reel bonus (frontend). Balance: ~+5%; mirrors Rush Hour. |
| Rewind |  | planned | active, 2/level | 2 | Yank the hook straight back at 3x speed, keeping whatever it holds |  | Needs: action fast_return (frontend reel boost until back). Balance: like a short Turbo Reel; 2 uses. |
| Lasso |  | planned | active, 1/level | 2 | While the hook is out, instantly grab the nearest item within 120 px of the tip |  | Needs: nearest-item grab. Balance: turns a miss into a hit; 1 use per stack. |
| Overcharge |  | planned | active, 1/level | 2 | Your next throw shoots 3x faster and can grab items of any size, up to 3 |  | Needs: one-throw Kraken. Balance: a taste of a hook form; ~+1 big haul per level. |
| Winch Overdrive |  | planned | active, 2/level | 2 | For 4 seconds, weight doesn't slow the reel at all |  | Needs: temporary strength override. Balance: big-gold finisher; compare with Turbo Reel. |
| Mirror Shot |  | planned | active, 1/level | 2 | Your next throw also fires a mirrored ghost hook |  | Needs: ghost hook (shared with Mirror Hook). Balance: one-throw taste of Mirror Hook. |
| Overclocked Winch |  | planned | passive | 1 | Reel speed +60%, but every 4th throw the winch jams for 2 seconds |  | Needs: jam counter + crank animation. Balance: net faster (~1.25x) with a rhythm to play around. |

## Planned: economy

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Prospector |  | planned | passive | 1 | Small gold is worth double |  | Needs: per-mineral value effect. Balance: small gold is ~30% of items but cheap; target ~1.10x. |
| Compound Gold |  | planned | passive | 1 | All items are worth +2% for every level you have cleared |  | Needs: value_mult that scales with run.level. Balance: weak early, ~+20% at level 10; a long-run pick. |
| Surplus |  | planned | passive | 1 | Money earned beyond the level's target pays +20% interest at the end of the level |  | Needs: end-of-level settlement. Balance: rewards over-performing; compare with Interest (planned). |
| Piggy Bank |  | planned | passive | 1 | 10% of every haul goes into a piggy bank that pays out x1.5 when the level ends |  | Needs: per-level savings. Balance: net +5%, but the payout lands after the target check: a trap pick on purpose? Decide. |
| Hoarder |  | planned | passive | 1 | All items are worth +3% for every trinket you own |  | Needs: value_mult from trinket count. Balance: with 5 trinkets it is +15%; strong in long runs. |
| Minimalist |  | planned | passive | 1 | All items are worth +25%, minus 3% for every other upgrade you own |  | Needs: value_mult from upgrade count. Balance: best picked early; worthless after ~8 upgrades. |
| Steady Income |  | planned | passive | 3 | Start every level with $60 |  | Needs: per-level starting money. Balance: flat $60 is ~8% of the level-2 quota, ~3% by level 6. |
| Tax Haven |  | planned | passive | 1 | Every target is 8% lower, but items are worth 5% less |  | Needs: target_mult in the difficulty engine. Balance: net ~+3%; a safety pick for weak runs. |
| Double or Nothing |  | planned | passive | 1 | If you finish a level with at least double its target, keep a x1.3 value bonus for the next level; otherwise lose 10% of your money |  | Needs: end-of-level check. Balance: rewards strong players; harsh on weak ones. |
| Gold Vein |  | planned | passive | 3 | Every level has 3 extra small gold nuggets |  | Needs: level generation modifier. Balance: +$150/level; ~1.05x. |
| Diamond Dust |  | planned | passive | 1 | Diamonds appear from level 1 and 50% more often |  | Needs: spawn weight modifier. Balance: ~+$400 per level at most; pair with Gem builds. |
| Sell Rocks |  | planned | active, 1/level | 1 | Sell every rock on the field for $15 each; they disappear |  | Needs: backend removes rocks and pays. Balance: clears the field and pays ~$100-150. |
| Last Call |  | planned | active, 1/level | 1 | Use in the final 15 seconds: your next 2 hauls are worth x3 |  | Needs: time-window rule. Balance: Gold Rush's risky cousin. |
| Gold Rain |  | planned | active, 1/level | 2 | Drop 5 small gold nuggets from the surface at random places |  | Needs: backend spawns items mid-level (seeded). Balance: +$250 per use. |
| Appraise |  | planned | active, 1/level | 1 | For 8 seconds, every item shows its value and chests show what is inside |  | Needs: frontend value labels; chest outcome is already decided by the backend seed. Balance: info only. |
| Double Down |  | planned | active, 1/level | 1 | Bet half your money this level: reach the target within 30 seconds to win it back double |  | Needs: wager state + timer check. Balance: pure gamble; offer only from level 3. |
| Vault Breaker |  | planned | active, 1/level | 1 | Open every golden chest on the field right where it is |  | Needs: backend opens chests in place (trinket or gold). Balance: saves the trips; strong with Treasure Hunter. |

## Planned: time

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Clock Stopper |  | planned | passive | 1 | The timer pauses while the hook carries a gem |  | Needs: timer pause condition. Balance: gems are rare and light; ~+1-2 s per level. |
| Critical Timing |  | planned | passive | 1 | Critical hits add 2 seconds to the clock |  | Needs: time bonus on crit. Balance: scales with crit builds only. |
| Time Loan |  | planned | active, 1/level | 1 | Get 15 seconds now; the next level is 10 seconds shorter |  | Needs: next-level time modifier. Balance: net +5 s now; a clutch tool. |

## Planned: risk

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Cursed Idol |  | planned | passive | 1 | Gain a random trinket at the start of every level, but one rock per level becomes a cursed rock (-$200 if hooked) | L3+ | Needs: per-level trinket grant + cursed rock item. Balance: trinkets are worth ~5-15% each; the curse is avoidable. |
| Mimic Chests |  | planned | passive | 1 | Golden chests may be mimics: half bite (-$100), half hold two trinkets |  | Needs: chest outcome table. Balance: high variance trinket farming. |

## Planned: field

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Unstable Ground |  | planned | passive | 1 | TNT barrels appear twice as often, blasts are 50% bigger, and blown-up rocks leave small gold behind | L2+ | Needs: spawn modifier + blast radius mult + spawn on blast. Balance: turns rocky levels into gold. |
| Tremors |  | planned | passive | 1 | Every 15 seconds, 2 random small items fall from the surface into the field |  | Needs: mid-level spawns (backend) + falling animation. Balance: ~+$200 per level. |
| Fossil Bed |  | planned | passive | 1 | Fossils start appearing in levels (they unlock special rewards) |  | Needs: fossil mineral + 0.6 save data. Balance: no direct value; meta progression hook. |
| Reroll |  | planned | active, 1/level | 1 | Throw away this level's field and generate a new one (the timer keeps running) |  | Needs: backend regenerates items mid-level (seeded by level + reroll count). Balance: escape a bad field. |
| Shockwave |  | planned | active, 1/level | 2 | Push every item within 150 px of the hook tip 60 px toward the surface |  | Needs: move items (frontend + backend sync). Balance: shortens later throws. |
| Seismic Charge |  | planned | active, 1/level | 1 | Shake the ground: every item moves 40 px toward the surface |  | Needs: move all items + backend sync. Balance: ~10% shorter throws for the rest of the level. |
| Bait |  | planned | active, 1/level | 1 | Drop bait: for 6 seconds, living gold and creatures move toward the hook |  | Needs: creatures (Living Gold, Goblin, Bird). Balance: only useful with those; offer only then. |

## Planned: crit

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Sharp Eye |  | planned | passive | 2 | Gems have +15% critical hit chance |  | Needs: per-category crit chance. Balance: gems are big money; ~1.04x. |
| Chain Crit |  | planned | passive | 1 | After a critical hit, your next haul has +25% crit chance |  | Needs: one-haul crit buff. Balance: only good with base crit; ~+5% at 20% crit. |
| Crit Magnet |  | planned | passive | 1 | Critical hits also pull every small gold within 100 px onto the hook on its next throw |  | Needs: one-throw magnet buff on crit. Balance: crit build + magnet build bridge. |
| Fortune Cookie |  | planned | passive | 1 | Your first haul of every level is always a critical hit |  | Needs: first-haul flag. Balance: aim the first throw at the biggest gold; ~+3-5%. |

## Planned: control

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Freeze Frame |  | planned | active, 2/level | 2 | Stop the swing exactly where it is for 3 seconds |  | Needs: swing pause. Balance: cheaper aim help than Bullet Time. |

## Planned: companion

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Canary |  | planned | passive | 1 | A canary warns you: items worth more than $300 sparkle |  | Needs: frontend highlight only. Balance: information, no stats; helps new players. |
| Call the Mole |  | planned | active, 1/level | 2 | A mole digs up the 3 nearest small items and brings them to you |  | Needs: companion (shared with Mole Companion). Balance: ~+$150 per use. |

## Planned: other

| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |
|---|---|---|---|---|---|---|---|
| Rock Collector |  | planned | passive | 1 | Rocks are worth 3x as much |  | 需要新效果：按物品类别加价值（category = rock） |
| Gem Expert |  | planned | passive | 2 | Diamonds and rubies are worth 50% more |  | 需要新效果：按物品类别加价值（category = gem） |
| Ruby Resonance |  | planned | passive | 1 | Each ruby raises crit chance by 5% instead of 3% |  | 需要新效果：修改 gems.json 里红宝石的 each（上限不变） |
| Treasure Hunter |  | planned | passive | 2 | Golden chests appear more often and hold 50% more gold |  | 需要关卡生成支持：调整宝箱出现权重和价值 |
| Second Wind |  | planned | passive | 1 | Once per run: if time runs out within 10% of the target, get 10 extra seconds |  | 需要关卡结束时的判断逻辑；每局只触发一次 |
| Magnet Pulse |  | planned | active, 1/level | 2 | Pull all small gold within 150 px straight onto the hook |  | 和 Double Hook 搭配：可一次带回多个 |
| X-Ray |  | planned | active, 1/level | 1 | Show the value of every item for 10 seconds, including what is inside chests |  | 需要前端显示数值；宝箱价值后端已经生成好 |

## Transformations

Own enough different items of one family and you transform.

| Transformation | Family | Needs | Members | Effect | Notes |
|---|---|---|---|---|---|
| Magnetron | magnet | 3 of 6 | Magnetic Hook, Magnet Pulse, Magnetic Field, Lodestone Core, Orbiting Pebbles, Magnet Ring | The magnet pulls medium gold too, not just small, and it reaches further (up to 80 px) | Visual: blue sparks along the rope. The first transformation to build: magnet code already exists. |
| Demolitionist | boom | 3 of 9 | Dynamite, Detonator, Blasting Cap, Demolition Expert, Unstable Ground, Pact of Ash, Pickaxe Throw, Special Delivery, Blast Goggles | Every explosion is 30% bigger, and every blast that destroys a rock leaves 2 small gold nuggets behind | Visual: the miner wears a hard hat with a fuse. Explosions are already backend-validated. |
| Beastmaster | beast | 3 of 12 | Mole Companion, Pebble the Golem, Snake Charmer, Mimic Pup, Beast Whistle, Golden Goose, Magpie, Pack Mule, Prospector Bat, Lucky Ferret, Mole Sapper, Firefly Swarm | Creatures move 50% slower and are worth double, and your companions work twice as fast | Visual: a bear-skin hat. |
| Tycoon | greed | 3 of 8 | Midas Touch, Greedy Gut, Tithe Shrine, Coin Fountain, Interest, Gold Rush, Jackpot Bell, Scrap Baron | Every $1,000 you earn in a level adds 2 seconds to the clock | Visual: top hat and monocle on the miner. Pure value, so balance with the simulator. |
| Chronomancer | time | 3 of 9 | Overtime, Time Freeze, Leech Line, Clock Stopper, Hourglass Sand, Sand of Time, Old Camera, Miner's Watch, Hourglass of Ages | Time runs at half speed while the hook is reeling in treasure | Visual: a wizard's hat, and a clock on the hook. Balance: time used to stand still; playtest: too strong, most of all with a slow reel. Simulated on top of its members: +19-37% money then (+46% with a Black Hole), +6-21% now (+23%). Only for gems it was worth nothing. |
| Wanderer | path | 3 of 8 | Boomerang Line, Forked Line, Serpentine Line, Pinball Claw, Chain Hook, Phase Hook, Gravity Well, Ricochet Hook | Every trajectory you own already stacks on the same throw; Wanderer adds one plain wall bounce on top: off it comes like a ball, dead straight, without aiming at anything | The Isaac 'everything stacks' fantasy: a forked, serpentine, ricocheting boomerang. Needs a trajectory pipeline that composes. Balance: the bounce used to turn toward the nearest treasure, like Ricochet Hook's, and Gravity Well went on steering after it; playtest: way too strong. Simulated on top of its three members: +11-14% money then, +4-8% now with the strongest set (Gravity Well, Phase Hook, Serpentine). |
| Superconductor | storm | 3 of 6 | Static Charge, Gem Spark, Storm Cloud, Dynamo, Thunderbolt, Storm in a Bottle | Lightning leaps on to one more treasure nearby and pulls it in too (once a throw) | Visual: the miner's hair stands on end. The nearest treasure within 120 px of the one that was struck. All lightning together pulls in 3 items a throw at most. |

## Named synergies

Specific pairs that do something extra together.

| Combo | Items | Status | Effect |
|---|---|---|---|
| Most Wanted | Bounty Board + Treasure Map | live | the bounty is on the Golden Idol, and the poster shows where it's buried |
| Last Shot | Buzzer Beater + Old Camera | live | what still comes home after time runs out pays double too |
| Mine Elevator | Mole Sapper + Deep Diver | live | treasure lifted out of the deep keeps its 30% bonus |
| Locksmith's Pet | Mimic Pup + Skeleton Key | live | the pup's chests hold 50% more gold too, trinket or not |
| Bumper Crop | Golden Soil + Gold Rain Totem | live | it waters the soil, and a nugget grows at once, every time |
| Garden Sprinkler | Golden Soil + Coin Fountain | live | it waters the soil, and the next nugget grows 6 seconds sooner, every time |
| Mine Elevator | Seismograph + Deep Diver | live | treasure lifted out of the deep keeps its 30% bonus |
| Snakeskin Boots | Snake Charmer + Snake Boots | live | snakes sell for twice as much |
| Round Trip | Boomerang Line + Double Hook | idea | Carries up to 3: two on the way out, one on the way back. |
| Sweeper | Boomerang Line + Magnetic Hook | idea | The magnet stays on during the return arc, so it sweeps two lanes. |
| Twin Magnets | Forked Line + Magnetic Hook | idea | Both prongs are magnetic. |
| Event Horizon | Forked Line + Black Hole | idea | Both prongs pull things in; a throw can clear a whole pocket. |
| Gravity Wave | Serpentine Line + Black Hole | idea | The pull sweeps the whole band, not just the tip. |
| Fine Comb | Serpentine Line + Precision | idea | Grab range applies along the whole wave. |
| Arcade Mode | Pinball Claw + Ricochet Hook | idea | Walls bounce too, and every bounce adds +10% to the haul instead of $10. |
| Asteroid Belt | Orbiting Pebbles + Magnetic Hook | idea | The pebbles become magnetic and their orbit widens to 50 px. |
| Tentacle Orbit | Orbiting Pebbles + Kraken Tentacle | idea | Items the pebbles catch don't use up the Kraken's capacity. |
| Lightning Rod | Chain Hook + Static Charge | idea | Each leap counts as 2 charges. |
| Burrower | Phase Hook + Sandworm | idea | The worm swims through rock and keeps homing on treasure behind it. |
| Mother Lode Sense | Gravity Well + Heavy Duty | idea | Giant gold counts as a target, and heavy loads reel 20% faster. |
| Golden Shrapnel | Blasting Cap + Midas Claw | idea | Every rock a blast destroys leaves $15 of gold dust that flies to you. |
| Chain Reaction | Blasting Cap + Demolition Expert | idea | Blasts can set off TNT barrels. |
| Cold Blooded | Frost Claw + Snake Charmer | idea | Frozen snakes are worth double. |
| Flash Frozen | Frost Claw + Living Gold | idea | Frozen living gold can't wander off and keeps its double value. |
| Free Rider | Lodestone Core + Featherweight | idea | Nuggets stuck to the lodestone weigh nothing. |
| Great Work | Alchemist's Touch + Philosopher's Stone | idea | Transmuted gems count as diamonds and are worth $2000. |
| Master Jeweler | Alchemist's Touch + Gem Expert | idea | Transmutation chance rises to 25%. |
| Lucky Echo | Echo Grab + Lucky Strike | idea | Critical hits double the echo chance for that grab. |
| Borrowed Time | Leech Line + Clock Stopper | idea | Gems add 3 seconds instead. |
| Thunderclap | Static Charge + Detonator | idea | Using Detonator fully charges the line. |
| Refraction | Prism Claw + Alchemist's Touch | idea | Shimmering nuggets always transmute into gems. |
| Money Magnet | Coin Fountain + Magnetic Hook | idea | Fountain nuggets land in a line right under the winch. |
| Golden Appetite | Greedy Gut + Midas Touch | idea | Every $400+ haul adds +2% instead. |
| Wildfire | Hot Streak + Momentum | idea | The streak never resets on a miss, only on a rock. |
| Glittering Path | Treasure Sense + Diamond Dust | idea | Diamonds are pulled 80 px instead. |
| Pious Hoarder | Tithe Shrine + Hoarder | idea | The shrine only needs $350. |
| Overload | Crit Cascade + Glass Cannon | idea | Each crit refills one use of every active. |
| Two Talons | Prospector Bat + Double Hook | idea | The bat carries two small items per trip. |
| Rock Eaters | Pebble the Golem + Bore Drill | idea | The golem stomps every 5 seconds. |
| Pack Hunter | Lucky Ferret + Frost Claw | idea | Stunned creatures are also frozen, so snakes can be hooked. |
| Idol Hunter | Mole Sapper + Treasure Map | idea | The sapper always goes for the Golden Idol first. |
| Lantern Bugs | Firefly Swarm + Night Shift | idea | In the dark, the fireflies light up the 6 most valuable items. |
| Feeding Frenzy | Mimic Pup + Kraken Tentacle | idea | It only needs 2 rocks per chest. |
| Spawning Run | Underground River + Living Gold | idea | Living gold swims upstream and gathers at the river's edge. |
| Crystal Harvest | Crystal Garden + Black Hole | idea | New clusters grow in groups of two. |
| Cold Blooded | Snake Charmer + Frost Claw | idea | Charmed snakes caught while frozen are worth $160. |
| Wyrm | Pact of Hunger + Sandworm | idea | With Sandworm and Bore Drill: a worm that tunnels straight through rock and never stops homing. |
| Golden Singularity | Pact of Hunger + Black Hole | idea | With Black Hole and Midas Claw: everything sucked in turns to gold. |
| Leviathan | Pact of Hunger + Kraken Tentacle | idea | With Kraken and Sandworm: a giant worm with tentacles that grabs everything in its path and eats 30%. |
| Gravedigger | Pact of Hunger + Bore Drill | idea | With Bore Drill and Black Hole: shredded rocks become a vortex that pulls treasure in. |
| Glass Drill | Pact of Glass + Bore Drill | idea | The drill never brings rocks back, so the curse can't touch you. |
| Creature of the Night | Pact of Shadows + Night Shift | idea | Night Shift's lantern circle doubles in size. |
| Abyssal Winch | Pact of the Deep + Heavy Duty | idea | No reel penalty in the Deep. |
| Firestorm | Pact of Ash + Blasting Cap | idea | Every grab is a paid explosion. |
| Lucky Cannon | Horseshoe + Glass Cannon | idea | Guaranteed crits pay x4. |
| Old Ways | Family Heirloom + Minimalist | idea | +8% per level instead. |
| Reflected Idol | Mirror Nugget + Treasure Map | idea | The mirror can copy the Golden Idol. |
| Tentacle Jackpot | Jackpot Bell + Kraken Tentacle | idea | 4 items in one throw pays triple. |
| Singularity Jackpot | Jackpot Bell + Black Hole | idea | Rocks don't count against the bell. |
| Gilded Scrap | Scrap Baron + Midas Claw | idea | Scrap pays $400 per 5 instead. |

## A match for one boss

What these do on that boss's level, on top of their normal effect. No boss needs any of them.

| Boss | Item | Against it |
|---|---|---|
| Rock Golem | Pickaxe Throw | rocks aren't the only thing it can hit |
| Rock Golem | Rock Hammer | one good pull may start something |
| Rock Snake | Snake Charmer | the bigger the snake, the odder the charm works |
| Rock Snake | Snake Boots | it has a score to settle with your boots |
| Nugget Burglar | Lead Line | it seems to know something about his plans |
| Nugget Burglar | Loose Change | old habits die hard |
| King Rex | Mimic Pup | it has had its eye on those old bones |
| King Rex | Rubber Band | he really shouldn't chew on that |
| Big Gus | Handbrake | it bites on more wheels than your own |
| Big Gus | Dynamite Belt | a stick or two always goes missing |

## Trinkets

| Name | Grade | Status | Effect | Notes |
|---|---|---|---|---|
| Lucky Charm | B | live | Critical hit chance +5% |  |
| Leather Gloves | B | live | Reel speed +5% |  |
| Miner's Lamp | A | live | Grab range +4 px |  |
| Copper Coin | B | live | All items are worth 5% more |  |
| Rubber Band | A | live | The hook shoots 12% faster |  |
| Loose Change | B | live | Start every level with $75 |  |
| Rock Hammer | SS | live | Rocks are worth three times as much |  |
| Snake Boots | B | live | Snake bites don't cost you any time |  |
| Miner's Watch | A | live | Every level lasts 5 seconds longer |  |
| Magnet Ring | A | live | Small gold within 45 px of the hook is pulled in (1 item a throw) | 和 Magnetic Hook 叠加范围 |
| Iron Winch | A | live | Heavy loads slow you less |  |
| Gem Pouch | B | live | Gems are worth 25% more: diamonds, rubies, crystal shards, Diamond Moles | Alchemist's Touch 变出的宝石也算。模拟：普通局总收入约 +6%（Copper Coin 约 +4%） |
| Old Camera | B | live | Photo finish: when time runs out, the ground freezes, and the hook and your companions still bring home what they're after |  |
| Four-Leaf Clover | B | live | The first item you bring back every level is a critical hit |  |
| Beast Whistle | A | live | Creatures move 40% slower and are worth 50% more |  |
| Blast Goggles | B | live | Explosions are 25% bigger |  |
| Golden Gloves | S | live | Reel speed +10%, all items worth 10% more |  |
| Ruby Amulet | S | live | Critical hits pay x3 instead of x2 | 模拟：普通局约 +6%；3 层 Lucky Strike 时约 +23% |
| Dynamite Belt | B | live | Your active enhancement has 1 more use per level | 每个主动强化 +1 次，不按层数叠加 |
| Smelling Salts | A | live | Once a level, if time runs out before you've reached the goal, you get 8 more seconds |  |
| Skeleton Key | A | live | Golden chests (the Mimic Pup's too) have a false bottom: they hold 50% more gold, and you get it even when there's a trinket inside | Without it, a chest holds a trinket or gold, never both. |
| Insurance Policy | A | live | If a level ends with you a little short (by up to 25% of what it asked for), it pays the difference. Then it's used up | It leaves your trinkets when it pays, so chests can hold a new one. Not for boss levels: those are won by beating the boss. |
| Golden Goose | A | live | A goose waddles along the surface and lays a golden egg worth $200 for every 10 items you bring back |  |
| Storm in a Bottle | SS | live | Uncorked on the first throw of every level: lightning strikes the nearest gem and pulls it onto your hook | Counts toward Superconductor. Without a gem that the hook can lift: the nearest treasure. |
| Midas Crown | SS | live | All items are worth 30% more | King Rex wears it, and only he drops it (it was an ordinary chest trinket with +20% before) |
| Titan Winch | S | live | Lift extra-heavy items, and heavy loads slow you much less | 和 Heavy Duty 同时拥有时效果叠加 |
| Hourglass of Ages | SS | live | Every level lasts 15 seconds longer |  |
| Loaded Dice | SS | live | Critical hit chance +10%, and critical hits pay x3 instead of x2 |  |
