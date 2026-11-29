# Slapjam #3 entry — progress

## Current state
- Jam: Slapjam #3, 2026-11-28 15:00 UTC → 2026-11-30 15:00 UTC (22:00 VN Nov 28 → 22:00 VN Nov 30). Mobile portrait HTML5 on itch.io. Theme revealed at start (itch page / Discord); user pastes it.
- Theme = **One Button**. Game "INFINITE LOOP", branch `dev`. Hero always runs; HOLD = turn (loop radius TURN_R 2.3), RELEASE = straight; release after hold ≥0.55s = slingshot dash (invincible, rams enemies). Ghost ring shows where a hold loops; charge ring shows dash power. Level-up: highlight auto-cycles, tap anywhere picks. Test hook `setHold(bool)`; `test/onebutton.mjs` screenshots hold/dash/level-up.
- All theme content in `src/theme.js` (texts, colors, enemy stats, upgrade names, primitive model builders). Engine in `src/main.js`, synth audio `src/audio.js`.
- Tests (need `npx vite build && npx vite preview --port 4173`): `test/smoke.mjs`, `test/bot.mjs <outdir> <secs>`, `test/loop.mjs`, `test/arsenal.mjs`. Use deviceScaleFactor 1 (headless swiftshader is slow).

## Assets downloaded (CC0) in `assets-src/` (gitignored, pruned to 63 MB)
- KayKit Adventurers (hero: Knight/Rogue/Mage..., 76 clips), KayKit Skeletons (enemies), KayKit Halloween Bits (props).
- Quaternius (via trebeljahr/quaternius-showcase mirror): easy_enemies (Rat, Spider, Wasp, Frog, Snake), dinosaurs (Trex = boss candidate), animals (Wolf, Bull...), single_knight, medieval_weapons.
- Pick pack after theme is known. Perf plan: skinned+animated only for hero/boss/elite; swarm = static GLB pose + procedural bob.

## Last commit
- (see git log) GLB models commit; before that ccd515c: 4 extra weapons (boomerang, missiles, hot trail, mines) + 6 enemy types; arsenal/loop/bot tests pass, no console errors.

## In progress
- Fun/visual pass done: death pop anim, power-ups (vacuum/freeze/frenzy) from loops >=8, loop CHAIN bonus, screen flash, longer loop marks. GLB models done (src/models.js): hero KayKit Mage animated; swarm Quaternius critters/dinos baked static (1 draw call each); elite Stegosaurus + boss Trex animated. Bright mint palette; normal-blend glows. Props are still primitive server racks/crystals.

## Next
- Play on a real phone, tune TURN_R/dash/difficulty (bot survives ~86s, HP 120). Maybe bloom. Build zip, itch page text + AI tools list. Deadline 2026-11-30 22:00 VN: https://itch.io/jam/slapjam-ai-3
