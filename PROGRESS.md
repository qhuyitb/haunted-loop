# Slapjam #3 entry — progress

## Current state
- Jam: Slapjam #3, 2026-11-28 15:00 UTC → 2026-11-30 15:00 UTC (22:00 VN Nov 28 → 22:00 VN Nov 30). Mobile portrait HTML5 on itch.io. Theme revealed at start (itch page / Discord); user pastes it.
- Theme = **One Button**. Game "HAUNTED LOOP" (was INFINITE LOOP), branch `dev`. Hero always runs; HOLD = turn (loop radius TURN_R 2.3), RELEASE = straight; release after hold ≥0.55s = slingshot dash (invincible, rams enemies). Ghost ring shows where a hold loops; charge ring shows dash power. Level-up: highlight auto-cycles, tap anywhere picks. Test hook `setHold(bool)`; `test/onebutton.mjs` screenshots hold/dash/level-up.
- All theme content in `src/theme.js` (texts, colors, enemy stats, upgrade names, primitive model builders). Engine in `src/main.js`, synth audio `src/audio.js`.
- Tests (need `npx vite build && npx vite preview --port 4173`): `test/smoke.mjs`, `test/bot.mjs <outdir> <secs>`, `test/loop.mjs`, `test/arsenal.mjs`. Use deviceScaleFactor 1 (headless swiftshader is slow).

## Assets downloaded (CC0) in `assets-src/` (gitignored, pruned to 63 MB)
- KayKit Adventurers (hero: Knight/Rogue/Mage..., 76 clips), KayKit Skeletons (enemies), KayKit Halloween Bits (props).
- Quaternius (via trebeljahr/quaternius-showcase mirror): easy_enemies (Rat, Spider, Wasp, Frog, Snake), dinosaurs (Trex = boss candidate), animals (Wolf, Bull...), single_knight, medieval_weapons.
- Pick pack after theme is known. Perf plan: skinned+animated only for hero/boss/elite; swarm = static GLB pose + procedural bob.

## Last commit
- Evolution pass (see git log): spawn portals (bugs climb out 0.8s, harmless), bug tiers at 60/120/240s (bigger, tougher, aura ring, living bugs mutate; tier2 enrage <50% HP; tier3 split on death), hero forms at LV 5/10/15 (THEME.heroForms: scale, aura, halo, trail color, heal), one glowing relic orb per upgrade taken, new upgrades Slingshot+ (dashpow) and Tight Turn (tight), on-screen HOLD hint first 10s.
- Tests pass: loop, onebutton, evolve (`test/evolve.mjs`), bot (~91s survive), no console errors.

## In progress (2026-11-29, session 03)
- Round 2 per PLAN.md. Slice A DONE (860f592): monster movement styles + new types + monster skills; tests smoke/onebutton/evolve/loop/zoo pass, bot 150s survives 78s (harder; tune after user plays).
- Slice B DONE: 3 areas + boss->key->gate warp, light drift, motes, ACES+shadows. test/areas.mjs walks the flow. Hooks: warp(n), killBoss(), toGate(), area, gateOpen.
- Slice C DONE: gold + bounty -> scratch ticket (test/scratch.mjs, hook ticket()). localStorage key "gold" = bank.
- Slice D DONE: shop + 4 heroes + weapon evolution + permanent upgrades (test/heroes.mjs). localStorage: gold, heroes, hero, upg.
- Pushed to https://github.com/qhuyitb/haunted-loop (dev). haunted-loop.zip + ITCH_PAGE.md ready; itch upload + jam submit NOT done yet (Chrome extension not connected).
- Next: user plays on phone + feedback; submit on itch before 30/11 22:00 VN. Was: D (shop, per-hero skills + evolving weapons), E.
- Test hooks: __game.zoom(k), test/zoo.mjs <out> [types] [zoom] [radius]. tools/slim-glb.mjs strips GLB anims (KayKit 4.7MB -> 0.4MB).

## Next
- User plays on phone → tune. Maybe shop/items (user mentioned "mua vật phẩm", not built). Build zip, itch page text + AI tools list. Deadline 2026-11-30 22:00 VN: https://itch.io/jam/slapjam-ai-3
