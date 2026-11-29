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
