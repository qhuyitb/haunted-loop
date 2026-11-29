# Haunted Loop

**Title:** Haunted Loop
**Short description (tagline):** One button. Lasso the monsters.
**Kind of project:** HTML (played in browser) · Viewport 720 × 1280 · Mobile friendly · Orientation: Portrait · Fullscreen button: on
**Genre:** Action · **Tags:** one-button, survivor, roguelite, mobile, 3d, halloween
**Jam:** Slapjam #3 — theme **One Button**

---

## Description

An arrow spins around your hero. That's your only control.

**HOLD** anywhere: run where the arrow points.
**RELEASE**: stop, and the arrow starts spinning again.
**HOLD LONG, then RELEASE**: slingshot dash. You're invincible while dashing, and each hero's special skill fires.

Your trail is a lasso. Run a loop around monsters and they're all banished at once. Bigger loops catch more of them and chained loops earn bonus gems. Your weapon fires on its own, so all your attention goes on where you run.

### Features
- **3 areas:** Haunted Graveyard → Pumpkin Woods → Blood Moon Crypt. Light fades from dusk to night as you play.
- **Giant bosses:** Bone Stegosaur, The Bull King, The Fire Rex (it breathes fire). Each boss drops a **key**. Grab it, follow the arrow to the glowing gate and run through to the next area.
- **Monsters that fly, crawl, slither and hop.** Each kind has a skill: spiders shoot slowing webs, ghosts teleport, wolves leap, skeletons throw bones, rats burrow, skeleton knights smash the ground, bulls charge.
- **4 heroes:** Mage, Rogue, Knight and Barbarian. Each has its own weapon and its own dash skill (Frost Nova, Fan of Knives, Shield Bash, Whirlwind).
- **Weapon evolution** at LV 5/10/15: 1 → 2 → 3 → 5 rays. The weapon in your hero's hand changes too.
- **Lucky Ticket:** kills fill a meter. When it's full, scratch a card and match 3 to win gold, upgrades, heals or power-ups.
- **Shop:** spend gold on new heroes and permanent upgrades.

### Controls
- Phone: touch and hold anywhere. Desktop: mouse button or Space.
- Level-up cards light up one by one. Tap when your pick is lit.

### Made with AI tools
Code, design and balancing were done with **Claude Code** (Anthropic). Sound effects and music are synthesized in code (Web Audio). Engine: three.js, built with Vite.

### Credits (CC0 assets)
- KayKit Adventurers, Skeletons and Halloween Bits, by Kay Lousberg (kaylousberg.com), CC0
- Quaternius animal, dinosaur and easy-enemies packs (quaternius.com), CC0

## Run locally
```
npm install
npx vite build && npx vite preview --port 4173
```
Tests (need the preview server): `node test/smoke.mjs <outdir>` and the other scripts in `test/`.
