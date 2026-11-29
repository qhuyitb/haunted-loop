// Everything theme-specific lives here: texts, colors, models, upgrade names.
// Re-theming the game = editing this file.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModels, loadOne, bakeStatic, animated } from './models.js';

export const THEME = {
  title: 'HAUNTED<br>LOOP',
  subtitle: 'One button. Lasso the monsters.',
  howto: '🔘 <b>ONE BUTTON.</b> An arrow spins around you<br>👆 <b>Hold</b> anywhere = run where it points, <b>release</b> = stop<br>➰ Run a loop around monsters to banish them all!<br>🚀 Hold long, then <b>release</b> = slingshot dash (invincible)<br>⚡ You shoot automatically. Level up: tap when your pick lights up<br>🗝️ Beat the boss, grab its key, run through the gate. 🎟️ Kills fill a scratch ticket',
  hint: 'HOLD TO RUN!',
  bossName: 'THE FIRE REX',
  bossAt: 180, // seconds until the boss arrives
  winTitle: 'THE CURSE IS BROKEN!',
  eliteAt: 110, eliteBanner: '★ ELITE MONSTER ★',
  loseTitle: 'YOU FELL',
  // run = 3 areas; each area boss drops a KEY that opens a gate to the next area. Lights drift from `light` to `night` over an area.
  areaBossAt: 70,
  areas: [
    { name: 'HAUNTED GRAVEYARD', boss: 'elite', bossName: 'BONE STEGOSAUR', mote: 0xd8ff6a,
      light: { bg: 0x2c2540, sky: 0xfff0dc, ground: 0x5a4a6a, sun: 0xffe2b8, hemi: 1.6, sunI: 2.4 },
      night: { bg: 0x161238, sky: 0xaabaff, ground: 0x2a2458, sun: 0x9fb0ff, hemi: 1.15, sunI: 1.5 } },
    { name: 'PUMPKIN WOODS', boss: 'bullking', bossName: 'THE BULL KING', mote: 0xff9a30,
      light: { bg: 0x5a3a2a, sky: 0xffe6c0, ground: 0x6a5a2a, sun: 0xffc070, hemi: 1.7, sunI: 2.6 },
      night: { bg: 0x3a1a30, sky: 0xffa080, ground: 0x402040, sun: 0xff7a40, hemi: 1.25, sunI: 1.9 } },
    { name: 'BLOOD MOON CRYPT', boss: 'boss', bossName: 'THE FIRE REX', mote: 0xff5020,
      light: { bg: 0x2a0c14, sky: 0xffc0b0, ground: 0x502030, sun: 0xff9080, hemi: 1.45, sunI: 2.2 },
      night: { bg: 0x16040c, sky: 0xff7070, ground: 0x300810, sun: 0xff4040, hemi: 1.15, sunI: 1.8 } },
  ],
  waveBanners: { 45: 'THE SWARM RISES!', 100: 'THEY MULTIPLY!', 150: 'ENDLESS HORDE!' },
  // 3D models (CC0: KayKit by Kay Lousberg, Quaternius). anim = full skinned animation, else baked static pose.
  models: {
    hero:     { url: 'models/hero_Mage.glb', height: 1.9, anim: true, idle: 'Idle', run: 'Running_A', death: 'Death_A', show: ['Mage_'] },
    grunt:    { url: 'models/Spider.glb', height: 0.95, bright: 0.3 },
    runner:   { url: 'models/Rat.glb', height: 0.85, pose: 'run' },
    tank:     { url: 'models/Triceratops.glb', height: 1.6 },
    dasher:   { url: 'models/Velociraptor.glb', height: 1.4, pose: 'run' },
    spitter:  { url: 'models/Snake_angry.glb', height: 0.8, pose: 'attack' },
    eraser:   { url: 'models/Wasp.glb', height: 0.9, y: 0.5, pose: 'flying' },
    splitter: { url: 'models/Frog.glb', height: 1.0, pose: 'idle' },
    snake:    { url: 'models/Snake.glb', height: 0.7, pose: 'walk' },
    wolf:     { url: 'models/Wolf.glb', height: 1.1, pose: 'gallop' },
    bull:     { url: 'models/Bull.glb', height: 1.7, pose: 'gallop', bright: 0.3 },
    skeleton: { url: 'models/Skeleton_Minion.glb', height: 1.5, pose: 'walking_a', hide: ['Eyes'] },
    knight:   { url: 'models/Skeleton_Warrior.glb', height: 1.9, pose: 'walking_a', hide: ['Eyes'] },
    shaman:   { url: 'models/Skeleton_Mage.glb', height: 1.6, pose: 'walking_a', hide: ['Eyes'] },
    mini:     { url: 'models/Frog.glb', height: 0.5, pose: 'idle' },
    elite:    { url: 'models/Stegosaurus.glb', height: 5.2, anim: true, walk: 'Walk' },
    bullking: { url: 'models/Bull.glb', height: 5.5, anim: true, bright: 0.3, walk: 'Gallop' },
    boss:     { url: 'models/Trex.glb', height: 7.5, anim: true, walk: 'Run' },
  },
  // playable heroes: own auto-weapon, own dash skill (the one button), weapon evolves at hero forms (LV 5/10/15) incl. the model held in hand
  heroes: {
    mage: { name: 'Mage', price: 0, url: 'models/hero_Mage.glb', body: ['Mage_'], icon: '🧙',
      weapons: [['1H_Wand'], ['1H_Wand', 'Spellbook_open'], ['2H_Staff'], ['2H_Staff', 'Spellbook_open']],
      evo: ['Magic Bolt ×1', 'Twin Bolts ×2', 'Exploding Orbs ×3', 'Archmage Storm ×5'],
      skill: 'FROST NOVA', skillDesc: 'Dash ends in a freezing blast', hp: 110, speed: 6,
      shot: { kind: 'orb', dmg: 12, cd: 0.55, pierce: 0, speed: 22, life: 0.9, knock: 3.5, color: 0x8ff9ff } },
    rogue: { name: 'Rogue', price: 300, url: 'models/hero_Rogue_Hooded.glb', body: ['Rogue_'], icon: '🗡️',
      weapons: [['Knife'], ['Knife', 'Knife_Offhand'], ['1H_Crossbow', 'Knife_Offhand'], ['2H_Crossbow']],
      evo: ['Throwing Knife ×1', 'Twin Knives ×2', 'Piercing Bolts ×3', 'Repeater Crossbow ×5'],
      skill: 'FAN OF KNIVES', skillDesc: 'Dash throws knives all around', hp: 95, speed: 6.8,
      shot: { kind: 'knife', dmg: 8, cd: 0.34, pierce: 1, speed: 27, life: 0.8, knock: 2, color: 0xeef2ff } },
    knight: { name: 'Knight', price: 700, url: 'models/hero_Knight.glb', body: ['Knight_'], icon: '🛡️',
      weapons: [['1H_Sword', 'Round_Shield'], ['1H_Sword', 'Badge_Shield'], ['2H_Sword'], ['2H_Sword']],
      evo: ['Sword Wave ×1', 'Double Wave ×2', 'Stunning Wave ×3', 'Holy Greatsword ×5'],
      skill: 'SHIELD BASH', skillDesc: 'Dash blasts enemies away + 1.5s shield', hp: 150, speed: 5.6,
      shot: { kind: 'wave', dmg: 16, cd: 0.7, pierce: 3, speed: 15, life: 0.5, knock: 7, color: 0x9fd0ff } },
    barbarian: { name: 'Barbarian', price: 1200, url: 'models/hero_Barbarian.glb', body: ['Barbarian_Hat', 'Barbarian_Cape', 'Barbarian_Arm', 'Barbarian_Body', 'Barbarian_Head', 'Barbarian_Leg'], icon: '🪓',
      weapons: [['1H_Axe'], ['1H_Axe', '1H_Axe_Offhand'], ['2H_Axe'], ['2H_Axe', 'Barbarian_Round_Shield']],
      evo: ['Hand Axe ×1', 'Twin Axes ×2', 'Crushing Axes ×3', 'Berserker Greataxe ×5'],
      skill: 'WHIRLWIND', skillDesc: 'Dash ends in a spinning axe storm', hp: 135, speed: 6.2,
      shot: { kind: 'axe', dmg: 20, cd: 0.85, pierce: 1, speed: 15, life: 0.8, knock: 9, color: 0xffb36b } },
  },
  // permanent shop upgrades (gold): price = base * (lv + 1)^1.5
  shop: {
    hp:     { icon: '❤️', name: 'Vitality', desc: '+15 max HP', max: 5, base: 40 },
    dmg:    { icon: '⚔️', name: 'Sharpness', desc: '+8% damage', max: 5, base: 50 },
    magnet: { icon: '🧲', name: 'Greed Magnet', desc: '+15% pickup range', max: 3, base: 35 },
    gold:   { icon: '🪙', name: 'Lucky Purse', desc: '+20% gold from coins', max: 4, base: 45 },
  },
  palette: {
    bg: 0x2c2540, fog: 0x2c2540,
    ground1: '#b9ab9c', ground2: '#c2b5a6', line: '#8f8376',
    sky: 0xfff0dc, groundLight: 0x5a4a6a, sun: 0xffe2b8,
    accent: '#4ee6ff',
  },
  fx: { fire: 0xff7a2f, missile: 0xffa040, mine: 0xff3355, boom: 0xffd166, bullet: 0x8ff9ff, gem: 0x7dff8a, heart: 0xff5f7e, orbit: 0xffd166, nova: 0xff5fd2, chain: 0xbfe9ff, enemyBullet: 0xff4060, trail: 0x1fb6ff, loop: 0x3fd0ff },
  enemies: {
    grunt:  { hp: 20, speed: 2.7, r: 0.55, dmg: 6, xp: 1, color: 0x9dff5a, move: 'crawl', skill: 'web' },
    runner: { hp: 14, speed: 4.8, r: 0.42, dmg: 5,  xp: 1, color: 0xff9a3c, move: 'crawl', skill: 'burrow' },
    tank:   { hp: 60, speed: 1.7, r: 0.95, dmg: 14, xp: 5, color: 0xc65bff, heavy: true, charger: true, intro: 'TRICERATOPS! Upgrade Soul Lasso to loop them' },
    dasher: { hp: 30, speed: 1.7, r: 0.6, dmg: 9, xp: 2, color: 0xff4f9a, intro: 'RAPTORS! They flash, then charge' },
    spitter:{ hp: 24, speed: 2.1, r: 0.55, dmg: 6, xp: 2, color: 0x5fd0ff, move: 'slither', shooter: true, intro: 'SPITTING SNAKES shoot from afar!' },
    eraser: { hp: 18, speed: 3.5, r: 0.5, dmg: 5, xp: 2, color: 0xf4f7ff, move: 'fly', fly: 0.6, intro: 'WASPS cut your trail!' },
    splitter:{ hp: 45, speed: 2.0, r: 0.75, dmg: 8, xp: 2, color: 0xffe14d, move: 'hop', skill: 'lunge', intro: 'FROGS split when they pop!' },
    snake:  { hp: 22, speed: 3.0, r: 0.5, dmg: 6, xp: 1, color: 0x6fdc5a, move: 'slither', skill: 'lunge', intro: 'SNAKES slither in and strike!' },
    bat:    { hp: 10, speed: 5.2, r: 0.45, dmg: 4, xp: 1, color: 0x8a5cff, move: 'fly', fly: 1.5, swoop: true, intro: 'BATS swoop from the sky!' },
    ghost:  { hp: 26, speed: 2.2, r: 0.6, dmg: 7, xp: 2, color: 0xbfe9ff, move: 'fly', fly: 1.1, glow: 0x9fe8ff, skill: 'blink', intro: 'GHOSTS float through everything!' },
    wolf:   { hp: 26, speed: 5.4, r: 0.55, dmg: 7, xp: 1, color: 0xb9b9c9, move: 'run', skill: 'lunge', intro: 'WOLF PACK! They leap at you' },
    bull:   { hp: 90, speed: 1.8, r: 0.9, dmg: 14, xp: 4, color: 0x9a6a4a, charger: true, intro: 'BULLS charge in a straight line!' },
    skeleton:{ hp: 34, speed: 2.4, r: 0.5, dmg: 8, xp: 2, color: 0xf0ead8, skill: 'bone', intro: 'SKELETONS throw bones!' },
    knight: { hp: 120, speed: 1.6, r: 0.75, dmg: 15, xp: 6, color: 0xd8d2c0, heavy: true, skill: 'slam', intro: 'SKELETON KNIGHTS smash the ground!' },
    shaman: { hp: 40, speed: 2.0, r: 0.5, dmg: 7, xp: 3, color: 0xc65bff, shooter: true, spread: 3, intro: 'SKELETON MAGES cast bolts!' },
    bullking:{ hp: 1100, speed: 2.2, r: 2.4, dmg: 18, xp: 30, color: 0xb07a50, heavy: true, elite: true, charger: true },
    mini:   { hp: 6, speed: 3.9, r: 0.33, dmg: 4, xp: 1, color: 0xffd23f, move: 'hop', shape: 'grunt', scale: 0.55 },
    elite:  { hp: 520, speed: 1.9, r: 1.5, dmg: 18, xp: 30, color: 0xffb000, shape: 'tank', scale: 1.6, heavy: true, elite: true, skill: 'spikes' },
  },
  boss: { hp: 3200, speed: 2.3, r: 2.9, dmg: 25, xp: 60, color: 0xff3d6e },
  heroForms: [
    { level: 1, name: 'Novice', scale: 1, color: 0x4ee6ff },
    { level: 5, name: 'Adept', scale: 1.12, color: 0x4ee6ff, trail: 0x2fe6ff },
    { level: 10, name: 'Champion', scale: 1.25, color: 0xc65bff, trail: 0xb36bff },
    { level: 15, name: 'Legend', scale: 1.38, color: 0xffb000, trail: 0xffd166 },
  ],
  upgrades: {
    dmg:    { icon: '⚔️', name: 'Sharp Edge',    desc: '+25% damage', color: 0xff4f4f },
    rate:   { icon: '⏩', name: 'Quick Hands',  desc: '+20% fire rate', color: 0xffa040 },
    multi:  { icon: '🔱', name: 'Split Shot',        desc: '+1 ray', color: 0x8ff9ff },
    pierce: { icon: '🏹', name: 'Piercing',  desc: 'Shots pierce +1 enemy', color: 0xbfe9ff },
    orbit:  { icon: '🌀', name: 'Spirit Blades', desc: '+1 orbiting blade', color: 0xffd166 },
    nova:   { icon: '💥', name: 'Holy Pulse',  desc: 'Periodic shockwave (bigger each level)', color: 0xff5fd2 },
    chain:  { icon: '⚡', name: 'Storm Call',   desc: 'Chain lightning (+1 jump each level)', color: 0xbfe9ff },
    speed:  { icon: '👟', name: 'Swift Boots',  desc: '+12% move speed', color: 0x7dff8a },
    hp:     { icon: '❤️', name: 'Iron Heart',     desc: '+25 max HP and heal 25', color: 0xff5f7e },
    magnet: { icon: '🧲', name: 'Magnet',        desc: '+50% pickup range', color: 0xb36bff },
    heal:   { icon: '🩹', name: 'Potion',         desc: 'Heal 40% HP' },
    trail:  { icon: '🧵', name: 'Long Lasso',  desc: 'Trail lasts longer = bigger loops', color: 0x1fb6ff },
    looppow:{ icon: '♾️', name: 'Soul Lasso', desc: 'Loops crush big monsters and hurt bosses more', color: 0x3fd0ff },
    boom:   { icon: '💿', name: 'Moon Boomerang', desc: 'Throws rings that fly back (+1 ring/level)', color: 0xf4f7ff },
    missile:{ icon: '🚀', name: 'Seeker Sparks', desc: 'Seeking missiles that explode', color: 0xffa040 },
    fire:   { icon: '🔥', name: 'Flame Trail',   desc: 'Your trail burns monsters that touch it', color: 0xff7a2f },
    mine:   { icon: '🧨', name: 'Pumpkin Bomb',    desc: 'Drop mines as you run', color: 0xff3355 },
    dashpow:{ icon: '🎯', name: 'Slingshot+', desc: 'Dash hits harder and ends in a shockwave', color: 0xffe14d },
    tight:  { icon: '🔄', name: 'Quick Aim', desc: 'Arrow spins 20% faster', color: 0x1fb6ff },
    loopblast:{ icon: '💣', name: 'Loop Burst', desc: 'Closed loops explode outward', color: 0xffe14d },
  },
};

// ---------- shared toon material ----------
const grad = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter;
grad.needsUpdate = true;
export const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
const glow = (color) => new THREE.MeshBasicMaterial({ color });

const G = {
  sphere: new THREE.SphereGeometry(1, 16, 12),
  lowSphere: new THREE.IcosahedronGeometry(1, 1),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
};
const mesh = (geo, mat, s = [1, 1, 1], p = [0, 0, 0], r = [0, 0, 0]) => {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(...s); m.position.set(...p); m.rotation.set(...r);
  return m;
};

const white = glow(0xffffff), black = glow(0x111111);
function addEyes(g, y, z, size, spread) {
  for (const sx of [-1, 1]) {
    const e = mesh(G.sphere, white, [size, size, size], [sx * spread, y, z]);
    e.userData.noFlash = true;
    const p = mesh(G.sphere, black, [0.55, 0.55, 0.55], [0, 0, 0.55]);
    p.userData.noFlash = true;
    e.add(p); g.add(e);
  }
}

// Each builder returns { root, body }: root sits on the ground, body is animated (bob/squash).
const staticGeo = {};
export async function loadAssets(onProgress) {
  await loadModels(THEME.models, onProgress);
  for (const k in THEME.models) if (!THEME.models[k].anim) staticGeo[k] = bakeStatic(THEME.models[k]);
}
function fromModel(key) {
  const cfg = THEME.models[key];
  if (!cfg) return null;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  if (cfg.anim) {
    const a = animated(cfg, toon);
    body.add(a.model);
    a.play(cfg.walk || cfg.idle);
    return { root, body, mixer: a.mixer, play: a.play, cfg };
  }
  body.add(new THREE.Mesh(staticGeo[key], toon(0xffffff, { vertexColors: true, map: staticGeo[key].userData.map || null })));
  return { root, body, cfg };
}

// switch the playable hero: load only its GLB, show body + every weapon mesh it can hold (main toggles which)
export async function loadHero(id) {
  const h = THEME.heroes[id], m = THEME.models.hero;
  Object.assign(m, { url: h.url, show: h.body, extra: [...new Set(h.weapons.flat())] });
  await loadOne(h.url);
  return buildHero();
}
export function buildHero() {
  const fm = fromModel('hero'); if (fm) return fm;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const c = toon(0x4ee6ff), dark = toon(0x24305e), lite = toon(0xf4f7ff);
  body.add(mesh(G.box, lite, [0.9, 0.75, 0.7], [0, 0.75, 0]));             // torso
  body.add(mesh(G.box, c, [0.95, 0.2, 0.75], [0, 0.45, 0]));              // belt
  body.add(mesh(G.cyl, dark, [0.22, 0.25, 0.22], [-0.3, 0.2, 0], [0, 0, Math.PI / 2])); // wheels
  body.add(mesh(G.cyl, dark, [0.22, 0.25, 0.22], [0.3, 0.2, 0], [0, 0, Math.PI / 2]));
  const head = mesh(G.box, lite, [0.8, 0.6, 0.7], [0, 1.45, 0]);
  body.add(head);
  const visor = mesh(G.box, glow(0x10183a), [0.66, 0.34, 0.05], [0, 1.47, 0.36]);
  body.add(visor);
  for (const sx of [-1, 1]) body.add(mesh(G.box, glow(0x4ee6ff), [0.12, 0.14, 0.03], [sx * 0.15, 1.48, 0.39]));
  body.add(mesh(G.cyl, dark, [0.03, 0.35, 0.03], [0, 1.9, 0]));
  body.add(mesh(G.sphere, glow(0xff5fd2), [0.09, 0.09, 0.09], [0, 2.1, 0]));
  for (const sx of [-1, 1]) body.add(mesh(G.box, c, [0.18, 0.5, 0.2], [sx * 0.55, 0.75, 0.05], [0.3, 0, 0])); // arms
  return { root, body };
}

export function buildEnemy(type) {
  const fm = fromModel(type); if (fm) return fm;
  const d = THEME.enemies[type];
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const c = toon(d.color), dark = toon(new THREE.Color(d.color).multiplyScalar(0.45));
  const shape = d.shape || type;
  if (shape === 'grunt') {
    body.add(mesh(G.lowSphere, c, [0.55, 0.45, 0.6], [0, 0.5, 0]));
    body.add(mesh(G.lowSphere, dark, [0.35, 0.3, 0.3], [0, 0.55, 0.45]));
    for (let i = 0; i < 3; i++) for (const sx of [-1, 1])
      body.add(mesh(G.cyl, dark, [0.05, 0.5, 0.05], [sx * 0.55, 0.25, -0.25 + i * 0.25], [0, 0, sx * 0.9]));
    addEyes(body, 0.7, 0.62, 0.14, 0.15);
  } else if (shape === 'runner') {
    body.add(mesh(G.cone, c, [0.4, 0.9, 0.4], [0, 0.45, 0], [Math.PI / 2, 0, 0]));
    body.add(mesh(G.lowSphere, dark, [0.3, 0.3, 0.3], [0, 0.45, 0.35]));
    for (const sx of [-1, 1]) body.add(mesh(G.box, toon(0xffffff, { transparent: true, opacity: 0.6 }), [0.5, 0.03, 0.25], [sx * 0.35, 0.7, -0.1], [0, 0, sx * 0.3]));
    addEyes(body, 0.58, 0.55, 0.11, 0.12);
  } else if (shape === 'dasher') {
    body.add(mesh(G.box, c, [0.8, 0.55, 1.2], [0, 0.5, 0], [0, Math.PI / 4, 0]));
    body.children[body.children.length - 1].rotation.set(0.15, 0, 0);
    for (const sx of [-1, 1]) body.add(mesh(G.cone, toon(0xf4f7ff), [0.12, 0.6, 0.12], [sx * 0.28, 0.95, 0.35], [0.6, 0, sx * 0.4]));
    body.add(mesh(G.cone, dark, [0.35, 0.5, 0.35], [0, 0.5, -0.75], [-Math.PI / 2, 0, 0]));
    addEyes(body, 0.7, 0.58, 0.14, 0.18);
  } else if (shape === 'spitter') {
    body.add(mesh(G.lowSphere, c, [0.6, 0.55, 0.6], [0, 0.6, 0]));
    body.add(mesh(G.cyl, dark, [0.18, 0.5, 0.18], [0, 0.55, 0.6], [Math.PI / 2, 0, 0]));
    body.add(mesh(G.sphere, glow(0x1a0010), [0.13, 0.13, 0.05], [0, 0.55, 0.86]));
    for (const sx of [-1, 1]) body.add(mesh(G.sphere, dark, [0.15, 0.15, 0.15], [sx * 0.45, 0.95, -0.1]));
    addEyes(body, 0.85, 0.42, 0.13, 0.2);
  } else if (shape === 'eraser') {
    body.add(mesh(G.box, c, [0.75, 0.5, 1.0], [0, 0.4, 0]));
    body.add(mesh(G.box, toon(0xff6fa8), [0.77, 0.52, 0.35], [0, 0.4, -0.3]));
    addEyes(body, 0.55, 0.5, 0.13, 0.17);
  } else if (shape === 'splitter') {
    for (const [x, z, s] of [[-0.3, 0, 0.42], [0.3, 0, 0.42], [0, 0.3, 0.38], [0, -0.25, 0.4]]) body.add(mesh(G.lowSphere, c, [s, s, s], [x, 0.55, z]));
    body.add(mesh(G.lowSphere, dark, [0.3, 0.25, 0.25], [0, 0.5, 0.6]));
    addEyes(body, 0.8, 0.55, 0.14, 0.18);
  } else if (shape === 'bat') {
    body.add(mesh(G.lowSphere, c, [0.32, 0.3, 0.36], [0, 0, 0]));
    for (const sx of [-1, 1]) {
      body.add(mesh(G.cone, dark, [0.32, 0.75, 0.1], [sx * 0.55, 0.05, -0.05], [0, 0, sx * 1.75]));
      body.add(mesh(G.cone, dark, [0.08, 0.2, 0.08], [sx * 0.15, 0.32, 0], [0, 0, -sx * 0.3])); // ears
    }
    addEyes(body, 0.08, 0.28, 0.08, 0.11);
  } else if (shape === 'ghost') {
    body.add(mesh(G.sphere, toon(0xeaf6ff), [0.5, 0.5, 0.5], [0, 0.35, 0]));
    body.add(mesh(G.cone, toon(0xeaf6ff), [0.5, 0.9, 0.5], [0, -0.2, 0], [Math.PI, 0, 0]));
    for (const sx of [-1, 1]) body.add(mesh(G.lowSphere, toon(0xeaf6ff), [0.12, 0.1, 0.25], [sx * 0.48, 0.15, 0.05], [0, 0, sx * 0.6]));
    for (const sx of [-1, 1]) { const e = mesh(G.sphere, black, [0.09, 0.13, 0.05], [sx * 0.17, 0.45, 0.45]); e.userData.noFlash = true; body.add(e); }
    body.add(mesh(G.sphere, black, [0.1, 0.07, 0.05], [0, 0.25, 0.47]));
  } else {
    body.add(mesh(G.lowSphere, c, [0.95, 0.7, 1.05], [0, 0.75, 0]));
    body.add(mesh(G.box, dark, [0.05, 0.5, 1.6], [0, 1.25, 0]));
    body.add(mesh(G.lowSphere, dark, [0.5, 0.4, 0.4], [0, 0.65, 0.9]));
    for (const sx of [-1, 1]) body.add(mesh(G.cone, toon(0xf4f7ff), [0.1, 0.45, 0.1], [sx * 0.25, 0.5, 1.25], [Math.PI / 2, 0, 0]));
    addEyes(body, 0.95, 1.05, 0.17, 0.25);
    if (d.elite) body.add(mesh(G.cyl, toon(0xffffff), [0.45, 0.25, 0.45], [0, 1.5, 0])); // crown base
  }
  if (d.scale) for (const ch of body.children) { ch.position.multiplyScalar(d.scale); ch.scale.multiplyScalar(d.scale); }
  return { root, body };
}

export function buildBoss() {
  const fm = fromModel('boss'); if (fm) return fm;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const c = toon(THEME.boss.color), dark = toon(0x5a0d2a), gold = toon(0xffd166);
  body.add(mesh(G.lowSphere, c, [2, 1.6, 2], [0, 1.8, 0]));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    body.add(mesh(G.cone, dark, [0.3, 1, 0.3], [Math.cos(a) * 1.8, 2.3, Math.sin(a) * 1.8], [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9]));
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    body.add(mesh(G.cone, gold, [0.22, 0.6, 0.22], [Math.cos(a) * 0.6, 3.5, Math.sin(a) * 0.6]));
  }
  body.add(mesh(G.cyl, gold, [0.75, 0.3, 0.75], [0, 3.2, 0]));
  body.add(mesh(G.box, glow(0x1a0010), [1.4, 0.3, 0.1], [0, 1.3, 1.95]));
  addEyes(body, 2.1, 1.75, 0.38, 0.6);
  return { root, body };
}

// decorative props scattered around the arena
export function buildProp(i) {
  const g = new THREE.Group();
  if (i % 3 === 0) {
    const h = 2 + (i % 5) * 0.4;
    g.add(mesh(G.box, toon(0x2a2350), [1.2, h, 1.2], [0, h / 2, 0]));
    for (let k = 0; k < 3; k++) g.add(mesh(G.box, glow(k % 2 ? 0x4ee6ff : 0x7dff8a), [1.22, 0.06, 0.3], [0, 0.5 + k * 0.5, 0.46]));
  } else {
    const m = toon(i % 2 ? 0x5bd6ff : 0xc79bff);
    for (let k = 0; k < 3; k++) {
      const s = 0.35 + ((i * 7 + k * 3) % 5) * 0.12;
      g.add(mesh(G.cone, m, [s, s * 3, s], [(k - 1) * 0.5, s * 1.4, ((k * 5) % 3 - 1) * 0.3], [0, 0, (k - 1) * 0.3]));
    }
  }
  return g;
}

// Merge a model group into ONE mesh with vertex colors (1 draw call per enemy instead of ~12).
const _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4();
export function bake(group) {
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();
  const geos = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
    g.applyMatrix4(_rel.multiplyMatrices(_inv, o.matrixWorld));
    const c = o.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  });
  return new THREE.Mesh(mergeGeometries(geos), toon(0xffffff, { vertexColors: true }));
}
