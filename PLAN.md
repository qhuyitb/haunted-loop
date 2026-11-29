# Plan: polish pass after user feedback (2026-11-29)

Deadline: 2026-11-30 22:00 VN (itch.io/jam/slapjam-ai-3). Theme One Button: gameplay = one hold/release only; menus/shop may use normal taps.
Each slice: build, run tests (loop/onebutton/evolve/bot), screenshot, commit on `dev`.

## Direction (user, 2026-11-29)
- Build the look of the KayKit preview images in assets-src (Halloween Bits sample.png graveyard; Adventurers contents.png heroes + weapons). Borrow genre ideas from popular survivors / one-button mobile games, our own theme and code.

## Slice 1 — DONE (f1faf5c) Rotating-arrow controls (user chose this)
- Arrow spins around hero when not holding (W.aimSpin rad/s). HOLD = run toward arrow (arrow frozen). RELEASE = stop, arrow spins again.
- Release after hold >= DASH_MIN = slingshot dash in arrow direction. Remove ghost loop circle; draw arrow + short aim line.
- 'tight' upgrade -> "Quick Aim" (faster spin). Base trailTime 4.2 -> 6 so loops stay possible.
- Update hint text, howto, bot/loop tests (hook `aim(a)`).

## Slice 2 — Enemies: smoother, more, more kinds
- Smooth turning (lerp), lean, hop/weave per type. Spawn rate x~1.4, cap 240.
- New: wolf pack (Wolf.glb, fast, packs of 5 from one side), skeleton minion (tier>=1), skeleton warrior (tier>=2 tank). Lazy-load big GLBs after start.
- Brighten dark baked models (spider) via cfg.bright.

## Slice 3 — DONE Map (graveyard, src/map.js, 1 merged mesh)
- src/map.js loads public/models/halloween/*.gltf (copied from assets-src Halloween Bits), Lambert materials.
- Haunted garden arena: grass/dirt noise floor, path ring, KayKit Halloween Bits props (graves, fences, lanterns, pumpkins, crypt) scattered, fence border, lantern glows.

## Slice 4 — Meta: coins, character select, shop
- Enemies drop gold; total kept in localStorage.
- Menu: character select (Rogue_Hooded/Knight/Barbarian/Mage), each with stats + starting weapon; lock/unlock with gold.
- Shop: permanent buys (start HP, damage, speed, starting weapon).
- In-run evolution keeps aura/halo + swaps held weapon model per form (dagger -> sword -> axe -> hammer).

## Slice 5 — Weapon VFX
- Orbit blades = spinning sword models, boomerang = spinning axe, bullets colored/sized by damage, hit sparks.

## Then
- Build zip, itch page text + AI tools list, submit.

## Jam rules (itch.io/jam/slapjam-ai-3, read 2026-11-29)
- Theme One Button (single input), browser game on itch, touch controls, mobile portrait, aim 720x1280. Made with AI tools (no disclosure required). English page text recommended.
- Judged by hosts/judges only: Fun, Visual Appeal, Theme Following (equal weight).
- Deadline 2026-11-30 15:00 UTC (22:00 VN). NO updates during rating period, not even bugfixes -> test well before submitting.

## Next (state at end of 2026-11-29 session, last commit 1ed7c12 map)
- Slice 2 enemies (brighten spiders, smooth movement, more/wolves/skeletons), then slice 4 coins + character select + shop, slice 5 weapon VFX, then zip + itch page.

## Idea pending user OK (2026-11-29): Archero-style genre mechanics, own theme
- User wanted a drag joystick; told them it breaks One Button theme. Keep rotating arrow.
- Stop-to-shoot: while released (standing) auto-fire much faster/stronger; while running (hold) weak/no fire.
- Stage/room flow: clear a wave -> an arch gate glows -> run into it -> next stage (harder, new layout/tint), boss stage at the end.

## Round 2 (user request 2026-11-29 evening): variety, maps, meta, prettier 3D
Order = value per hour before the deadline. Each slice: build, tests (smoke/onebutton/evolve/bot + slice test), screenshot review, commit on `dev`.

### Slice A — Monsters that fly, crawl, slither, hop (replaces old slice 2)
- Movement styles per enemy def `move`: `crawl` (low, fast leg wiggle), `slither` (sine side-to-side path, body yaw wiggle), `hop` (parabolic hops, idle between), `fly` (hover y 1.2-1.8, bob, weave, no ground shadow scale), `walk` (default). Smooth turn (yaw lerp) + lean into turns for all.
- New types: `wolf` (Wolf.glb, pack of 5 from one side, fast), `ghost` (procedural translucent toon sheet, fly, phases through, weave), `bat` (procedural, fly, swoops in fast then retreats), `snake` (Snake.glb, slither), `skeleton` (KayKit Skeleton_Minion, walk, t>=60), `knightskel` (Skeleton_Warrior, heavy tank t>=120), `bull` (Bull.glb, telegraph then long charge). Brighten spider (cfg.bright).
- bakeStatic keeps uv + texture map for KayKit textured models. Copy only needed GLBs to public/models.
- Test: `test/zoo.mjs` spawns every type, screenshots, no console errors.

### Slice B — 3 areas linked by boss -> key -> gate, maps that change over time, prettier 3D
- Run = 3 areas: 1 Haunted Graveyard (dusk), 2 Pumpkin Woods (sunset orange), 3 Blood Moon Crypt (night red). User idea 2026-11-29: beat the area boss -> it drops a KEY -> pick it up -> one arch gate in the fence glows + arrow on HUD -> run into the gate -> fade, next area (new map, palette, harder enemy table, hero keeps level/upgrades). Area boss after ~70s in area: 1 Stegosaurus (current elite), 2 Bull King (big charging bull), 3 T-Rex final boss -> win.
- Bug evolution tier = area index (+1 mid-area at 40s) instead of fixed 60/120/240.
- Inside an area the map changes with time: sun angle/colour and fog drift dusk -> night, lanterns brighten, ambient particles thicken.
- map.js builds one Group per area from Halloween Bits (shared gltf load), each merged into one mesh; gates at the 4 arch positions.
- 3D look: ACES tone mapping, directional shadow (1024, frustum follows hero; casters hero/bosses/props), gradient sky dome, ambient particles per area (fireflies / leaves / embers).
- Test: hook kills boss -> key -> walk to gate -> area 2; screenshots of each area.

### Slice C — Gold + bounty scratch card
- Enemies drop gold coins (heavy/elite/boss more). Run gold shown in HUD; banked to localStorage at game over.
- Bounty meter in HUD fills with kills (goal 40, then +25 each ticket). Full -> game pauses, scratch-card screen: 3x3 hidden cells, scratch with finger/mouse drag (menu input, allowed by jam rule), auto-reveal at 60% or "REVEAL" button. 3 matching symbols = prize (Jackpot gold, free upgrade pick, full heal, Frenzy/Freeze/Vacuum, gold x small); no match = consolation gold.
- Test: hook fills meter, script drags across the card, checks prize applied.

### Slice D — Shop + hero ranks that look different
- Menu SHOP button -> screen with gold total and buys: Hero Rank 1-5 (model + weapon + colour per rank: Rogue_Hooded -> Rogue -> Knight -> Barbarian -> Mage, each with stat bonus), Max HP, Damage, Magnet, Gold gain. Prices rise per level. Only the current rank's model is loaded (lazy load on buy/preview).
- Menu preview shows current rank model turning.
- Test: give gold via localStorage, buy, rank model changes, stats applied at start.

- User 2026-11-29: each playable hero has its OWN skill (Rogue: shadow-step dash + daggers; Knight: shield bash, block; Barbarian: whirlwind spin; Mage: meteor/frost nova) and its own weapon that EVOLVES through tiers (dagger -> twin daggers -> ..., sword -> 2H sword, axe -> 2H axe, wand -> staff), each with one trait (pierce, knockback, cleave, burn). Ranks bought in the shop unlock heroes/weapon tiers. Look = KayKit preview images (bright toon 3D).
- Goldfish notes to handle: `hero` const must become rebuildable; only load the chosen hero GLB; gold banked once per run.

### Slice A extra (user): monster skills — spider web shot (slows), ghost blink, skeleton knight ground slam, shaman 3-bolt spread, bull charge, bat swoop, boss T-Rex fire breath cone.

### Slice E — if time: weapon VFX (old slice 5), then zip + itch page.
