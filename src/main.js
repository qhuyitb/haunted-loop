import * as THREE from 'three';
import { THEME, loadHero, buildEnemy, buildBoss, bake, loadAssets } from './theme.js';
import { buildMaps } from './map.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { initAudio, sfx, startMusic, toggleMute, isMuted, setIntense } from './audio.js';

// ================= setup =================
const $ = (id) => document.getElementById(id);
const wrap = $('game');
const P_ = THEME.palette;
document.title = THEME.title.replace(/<br>/g, ' ');
document.documentElement.style.setProperty('--accent', P_.accent);
document.documentElement.style.setProperty('--bg', '#' + new THREE.Color(P_.bg).getHexString());
$('title').innerHTML = THEME.title;
$('subtitle').textContent = THEME.subtitle;
$('howto').innerHTML = THEME.howto;
$('bossName').textContent = THEME.bossName;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(P_.bg);
scene.fog = new THREE.Fog(P_.fog, 20, 40);
const camera = new THREE.PerspectiveCamera(48, 9 / 16, 0.1, 200);
const CAM_OFF = new THREE.Vector3(0, 19, 11);

const hemi = new THREE.HemisphereLight(P_.sky, P_.groundLight, 1.6); scene.add(hemi);
const sun = new THREE.DirectionalLight(P_.sun, 2.2);
sun.position.set(6, 12, 5);
scene.add(sun, sun.target);
// real shadows for hero + big monsters (swarm keeps cheap blob shadows); shadow box follows the hero
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 }); sun.shadow.bias = -0.0015;

function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------- arena (graveyard map is built in map.js once assets load) ----------
const R = 34; // arena radius

// ---------- shared fx assets ----------
function radialTex(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const glowTex = radialTex();
const shadowTex = radialTex('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)');
const shadowGeo = new THREE.PlaneGeometry(1, 1);
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
function addShadow(root, size) {
  const s = new THREE.Mesh(shadowGeo, shadowMat);
  s.rotation.x = -Math.PI / 2; s.position.y = 0.03; s.scale.setScalar(size);
  root.add(s); return s;
}
const glowMats = {};
function glowSprite(color, size) {
  const m = (glowMats[color] ||= new THREE.SpriteMaterial({ map: glowTex, color, opacity: 0.75, depthWrite: false, transparent: true }));
  const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
}

// ================= game state =================
let state = 'menu';
let t = 0, kills = 0, score = 0, timeScale = 1, hitstop = 0, shake = 0, bossSpawned = false, bossDead = false, endless = false;
const player = { x: 0, z: 0, hp: 120, maxHp: 120, speed: 6, inv: 0, magnet: 2.4, level: 1, xp: 0, need: 10, face: 0, dead: false };
let W; // weapon stats
const upLv = {};
const enemies = [], bullets = [], ebullets = [], gems = [], rings = [];
let boss = null;

$('startBtn').disabled = true; $('startBtn').textContent = 'LOADING…';
await loadAssets((p) => { $('startBtn').textContent = `LOADING ${Math.round(p * 100)}%`; });
const world = await buildMaps(scene, R, glowSprite);
for (const a of world.areas) for (const s of a.glows) s.userData.base = s.scale.x;
$('startBtn').disabled = false; $('startBtn').textContent = 'PLAY';
// ---------- save data: bank gold, owned heroes, selected hero, shop levels ----------
const save = {
  get gold() { return +localStorage.getItem('gold') || 0; }, set gold(v) { localStorage.setItem('gold', v); },
  owned: JSON.parse(localStorage.getItem('heroes') || '["mage"]'),
  hero: localStorage.getItem('hero') || 'mage',
  upg: JSON.parse(localStorage.getItem('upg') || '{}'),
  write() { localStorage.setItem('heroes', JSON.stringify(this.owned)); localStorage.setItem('hero', this.hero); localStorage.setItem('upg', JSON.stringify(this.upg)); },
};
if (!THEME.heroes[save.hero]) save.hero = 'mage';
let hero, HERO;
async function setHero(id) {
  const h = await loadHero(id);
  if (hero) scene.remove(hero.root);
  hero = h; HERO = THEME.heroes[id];
  hero.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(hero.root);
  showWeapon(0);
}
function showWeapon(tier) {
  const want = HERO.weapons[tier], all = HERO.weapons.flat();
  hero.root.traverse((o) => { if (all.includes(o.name)) o.visible = want.includes(o.name); });
}
await setHero(save.hero);

// ================= hero evolution: forms at levels + one glowing relic per upgrade =================
const FORMS = THEME.heroForms;
let heroForm = 0;
const heroAura = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
heroAura.rotation.x = -Math.PI / 2; heroAura.position.y = 0.05; scene.add(heroAura);
const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffe14d }));
halo.rotation.x = Math.PI / 2; halo.add(glowSprite(0xffe14d, 1.6)); scene.add(halo);
const relicGroup = new THREE.Group(); scene.add(relicGroup);
const relics = new Map(); // upgrade id -> mesh
const relicGeo = new THREE.OctahedronGeometry(0.16);
function applyForm() {
  const f = FORMS[heroForm];
  hero.root.scale.setScalar(f.scale);
  heroAura.material.color.set(f.color); heroAura.visible = heroForm > 0; heroAura.scale.setScalar(1 + heroForm * 0.35);
  halo.visible = heroForm >= 2;
  if (!upLv.fire) trailCol.set(f.trail ?? THEME.fx.trail);
  relicGroup.clear(); for (const m of relics.values()) relicGroup.add(m);
}
function checkForm() {
  let nf = 0; FORMS.forEach((f, i) => { if (player.level >= f.level) nf = i; });
  if (nf <= heroForm) return;
  for (let f = heroForm + 1; f <= nf; f++) evolveWeapon(f);
  heroForm = nf; applyForm(); weaponHud();
  banner(`✨ WEAPON EVOLVED: ${HERO.evo[nf].toUpperCase()}!`, '#' + new THREE.Color(FORMS[nf].color).getHexString());
  sfx('heal'); sfx('level'); shake = Math.max(shake, 0.5);
  addRing(player.x, player.z, FORMS[nf].color, 9, 0.8); burst(player.x, 1.2, player.z, FORMS[nf].color, 40, 8, 0.3, 0.8);
  healPlayer(player.maxHp * 0.3);
}
// weapon evolution: tier 1 = +1 shot, tier 2 = the hero's trait, tier 3 = bigger, stronger, golden
function evolveWeapon(f) {
  showWeapon(f);
  if (f === 1) W.multishot++;
  else if (f === 2) {
    W.multishot++;
    if (save.hero === 'mage') W.shotBoom = 1.6;
    else if (save.hero === 'rogue') { W.pierce += 2; W.boltCd *= 0.85; }
    else if (save.hero === 'knight') { W.shotStun = 0.6; W.shotScale *= 1.4; }
    else { W.knock += 6; W.boltDmg *= 1.3; W.shotScale *= 1.3; }
  } else if (f === 3) { W.multishot += 2; W.boltDmg *= 1.4; W.shotScale *= 1.25; W.shotGold = true; }
}
// hero skill = what your slingshot dash does (still the one button)
const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
shieldMesh.visible = false; scene.add(shieldMesh);
function heroSkill(ph) {
  const id = save.hero, p = dash.pow || 0, f = heroForm;
  const around = (r, fn) => { for (const e of enemies) if (e.alive) { const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz); if (d < r + e.def.r) fn(e, dx / (d || 1), dz / (d || 1)); } };
  if (id === 'rogue' && ph === 'start') {
    const n = 10 + 2 * f;
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; fire(player.x, player.z, Math.sin(a), Math.cos(a), W.shot.speed, W.boltDmg * 1.5, W.pierce + 2); }
    sfx('throw');
  } else if (id === 'knight' && ph === 'start') {
    player.shield = 1.5; player.inv = Math.max(player.inv, 1.5);
    addRing(player.x, player.z, 0x9fd0ff, 4.5, 0.4); sfx('boom'); shake = Math.max(shake, 0.4);
    around(4.5, (e, nx, nz) => { damageEnemy(e, (20 + 25 * p) * (1 + 0.3 * f), nx, nz, 18); e.stun = Math.max(e.stun, 0.6); });
  } else if (id === 'mage' && ph === 'end') {
    const r = 4.2 + f * 0.6;
    addRing(player.x, player.z, 0x8ff9ff, r, 0.45); burst(player.x, 0.6, player.z, 0xbff6ff, 30, 8, 0.25, 0.6); sfx('nova');
    around(r, (e, nx, nz) => { damageEnemy(e, (18 + 20 * p) * (1 + 0.3 * f), nx, nz, 5); e.stun = Math.max(e.stun, 1.6); burst(e.x, 0.8, e.z, 0x8ff9ff, 2, 2, 0.18, 0.4); });
  } else if (id === 'barbarian' && ph === 'end') { player.whirl = 1.2 + 0.5 * p + 0.2 * f; sfx('cut'); }
}
function weaponHud() { $('weapon').textContent = `${HERO.icon} ${HERO.evo[heroForm].replace(/ ×\d+/, '')} · ${W.multishot} ray${W.multishot > 1 ? 's' : ''}`; }
function addRelic(id) {
  if (id === 'heal' || relics.has(id)) { const m = relics.get(id); if (m) m.scale.multiplyScalar(1.18); return; }
  const c = THEME.upgrades[id].color ?? 0xffffff;
  const m = new THREE.Mesh(relicGeo, new THREE.MeshBasicMaterial({ color: c })); m.add(glowSprite(c, 0.9));
  relics.set(id, m); relicGroup.add(m);
}
function updateHeroFx(dt) {
  const n = relicGroup.children.length, s = FORMS[heroForm].scale;
  relicGroup.children.forEach((m, i) => {
    const a = t * 1.8 + (i / Math.max(1, n)) * Math.PI * 2;
    m.position.set(player.x + Math.cos(a) * 0.95 * s, (1.9 + Math.sin(t * 3 + i) * 0.12) * s, player.z + Math.sin(a) * 0.95 * s);
    m.rotation.y += dt * 3;
  });
  heroAura.position.x = player.x; heroAura.position.z = player.z; heroAura.rotation.z += dt;
  heroAura.material.opacity = 0.35 + Math.sin(t * 4) * 0.15;
  halo.position.set(player.x, 2.25 * s, player.z); halo.rotation.z += dt * 2;
}

// ================= input (ONE BUTTON: hold = turn, release = go straight) =================
const input = { hold: false, id: null };
const keys = {};
wrap.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  if (state === 'levelup') { pickCard(); return; }
  if (state !== 'play') return;
  input.id = e.pointerId; input.hold = true;
});
const endTouch = (e) => { if (e.pointerId === input.id) { input.id = null; input.hold = false; } };
wrap.addEventListener('pointerup', endTouch);
wrap.addEventListener('pointercancel', endTouch);
window.addEventListener('keydown', (e) => { if (e.repeat) return; keys[e.code] = true; if (e.code === 'Escape' || e.code === 'KeyP') togglePause(); if (e.code === 'Space' && state === 'levelup') pickCard(); });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') togglePause(); });
wrap.addEventListener('contextmenu', (e) => e.preventDefault());

// ================= pools =================
const enemyPool = {}, bakedCache = {};
function spawnEnemy(type, x, z, hpMul = 1) {
  const isBoss = type === 'boss';
  const def = isBoss ? THEME.boss : THEME.enemies[type];
  let e = (enemyPool[type] ||= []).pop();
  if (!e) {
    const m = isBoss ? buildBoss() : buildEnemy(type);
    if (!m.mixer && m.body.children.length > 1) { // procedural: merge parts (GLB models are already one baked mesh)
      const baked = (bakedCache[type] ||= bake(m.body));
      m.body.clear(); m.body.add(new THREE.Mesh(baked.geometry, baked.material));
    }
    const mats = [];
    m.root.traverse((o) => {
      if (o.isMesh && o.material.emissive && !o.userData.noFlash) { o.material = o.material.clone(); mats.push(o.material); }
    });
    const shadow = addShadow(m.root, def.r * 2.6);
    if (isBoss || def.elite || def.heavy) m.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    if (def.glow) { const g = glowSprite(def.glow, def.r * 3.5); g.position.y = 0.4; m.body.add(g); }
    e = { type, root: m.root, body: m.body, mats, def, boss: isBoss, mixer: m.mixer, shadow };
    scene.add(m.root);
  }
  const tier = isBoss ? 0 : evoTier;
  hpMul *= 1 + 0.6 * tier;
  Object.assign(e, {
    tier, emerge: type === 'mini' ? 0 : EMERGE, enraged: false,
    x, z, kx: 0, kz: 0, hp: def.hp * hpMul, maxHp: def.hp * hpMul, flash: 0, flashOn: false, orbitCd: 0,
    phase: Math.random() * 6.28, spawnT: 0, alive: true, speed: def.speed * (0.9 + Math.random() * 0.2),
    atk: 2.5, charge: 0, warn: 0, stun: 0, skT: undefined, slam: 0, lunge: 0, lungeW: 0, breathing: false, cdx: 0, cdz: 0, yaw: Math.atan2(player.x - x, player.z - z), hop: Math.random(), swoopT: 0,
  });
  e.speed *= 1 + 0.1 * tier;
  e.root.visible = true; e.root.position.set(x, 0, z); e.root.scale.setScalar(0.01); e.body.position.y = 0;
  e.root.rotation.x = 0;
  for (const m of e.mats) m.emissive.setRGB(0, 0, 0);
  setAura(e);
  if (e.emerge > 0) { addRing(x, z, TIER_COL[tier], def.r * 3.2, EMERGE, false, 0.8); burst(x, 0.1, z, TIER_COL[tier], isBoss ? 30 : 5, 3, 0.2, 0.6); }
  enemies.push(e);
  return e;
}

// evolution: tier 0..3 bugs; aura ring under each evolved bug
const EMERGE = 0.8, TIER_COL = [0x7dff8a, 0x3fb8ff, 0xc65bff, 0xffb000];
const auraGeo = new THREE.RingGeometry(0.75, 1, 32);
const auraMats = TIER_COL.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
let evoTier = 0;
function setAura(e) {
  if (!e.aura) { e.aura = new THREE.Mesh(auraGeo, auraMats[0]); e.aura.rotation.x = -Math.PI / 2; e.aura.position.y = 0.05; e.root.add(e.aura); }
  e.aura.visible = e.tier > 0; e.aura.material = auraMats[e.tier];
  e.aura.scale.setScalar(e.def.r * 1.8);
  e.size = 1 + 0.15 * e.tier;
}
function evolveBugs(tier) {
  evoTier = tier;
  banner(`👹 MONSTERS GROW STRONGER! TIER ${tier}`, '#' + new THREE.Color(TIER_COL[tier]).getHexString());
  sfx('boss'); shake = Math.max(shake, 0.5); $('flash').style.opacity = 0.5; setTimeout(() => ($('flash').style.opacity = 0), 90);
  for (const e of enemies) if (e.alive && !e.boss && e.tier < tier) {
    const up = (1 + 0.6 * tier) / (1 + 0.6 * e.tier);
    e.hp *= up; e.maxHp *= up; e.speed *= (1 + 0.1 * tier) / (1 + 0.1 * e.tier); e.tier = tier; setAura(e);
    e.spawnT = 0.3; e.flash = 0.3; burst(e.x, 0.8, e.z, TIER_COL[tier], 4, 4, 0.22, 0.5);
  }
}

const bulletGeo = new THREE.SphereGeometry(0.16, 8, 6);
const bulletMat = new THREE.MeshBasicMaterial({ color: THEME.fx.bullet });
const ebulletMat = new THREE.MeshBasicMaterial({ color: THEME.fx.enemyBullet });
const bPool = [], ebPool = [];
const shotGeo = {
  orb: bulletGeo,
  knife: new THREE.BoxGeometry(0.07, 0.07, 0.75),
  wave: new THREE.TorusGeometry(0.75, 0.09, 6, 18, Math.PI).rotateX(Math.PI / 2),
  axe: (() => { const h = new THREE.BoxGeometry(0.08, 0.08, 0.7), b = new THREE.BoxGeometry(0.06, 0.38, 0.3).translate(0, 0, 0.25); return mergeGeometries([h, b.translate(0, 0.12, 0)]); })(),
};
const shotPools = {}, goldShot = new THREE.MeshBasicMaterial({ color: 0xffd166 });
function makeShot(kind, color) {
  const m = new THREE.Mesh(shotGeo[kind], new THREE.MeshBasicMaterial({ color }));
  m.add(glowSprite(color, kind === 'wave' ? 1.8 : 0.9)); scene.add(m);
  return { m, kind, mat: m.material };
}
function makeBullet(enemy) {
  const m = new THREE.Mesh(bulletGeo, enemy ? ebulletMat : bulletMat);
  m.scale.set(1, 1, enemy ? 1.6 : 2.6);
  if (enemy) m.scale.multiplyScalar(1.8);
  m.add(glowSprite(enemy ? THEME.fx.enemyBullet : THEME.fx.bullet, enemy ? 0.9 : 0.9));
  scene.add(m); return { m };
}
function fire(x, z, dx, dz, speed, dmg, pierce) {
  const kind = W.shot.kind;
  const b = (shotPools[kind] ||= []).pop() || makeShot(kind, W.shot.color);
  Object.assign(b, { x, z, vx: dx * speed, vz: dz * speed, dmg, pierce, life: W.shot.life, hit: new Set() });
  b.m.material = W.shotGold ? goldShot : b.mat;
  b.m.visible = true; b.m.position.set(x, 0.8, z); b.m.rotation.set(0, Math.atan2(dx, dz), 0);
  b.m.scale.setScalar(W.shotScale * (kind === 'orb' ? 1.4 : 1));
  if (kind === 'orb') b.m.scale.z *= 1.8;
  bullets.push(b);
}
const webMat = new THREE.MeshBasicMaterial({ color: 0xf4f7ff });
function fireEnemy(x, z, dx, dz, speed, dmg = 12) {
  const b = ebPool.pop() || makeBullet(true);
  Object.assign(b, { x, z, vx: dx * speed, vz: dz * speed, life: 4, dmg, web: false });
  b.m.material = ebulletMat;
  b.m.visible = true; b.m.position.set(x, 1, z); b.m.rotation.y = Math.atan2(dx, dz);
  ebullets.push(b);
  return b;
}

const gemGeo = new THREE.OctahedronGeometry(0.22);
const POWER = { vacuum: 0xb36bff, freeze: 0x7fe3ff, frenzy: 0xff7a2f };
const gemMats = { xp: new THREE.MeshBasicMaterial({ color: THEME.fx.gem }), big: new THREE.MeshBasicMaterial({ color: 0x5fd0ff }), heart: new THREE.MeshBasicMaterial({ color: THEME.fx.heart }) };
for (const k in POWER) gemMats[k] = new THREE.MeshToonMaterial({ color: POWER[k], emissive: POWER[k], emissiveIntensity: 0.4 });
const gemPool = { xp: [], big: [], heart: [], vacuum: [], freeze: [], frenzy: [], key: [], coin: [] };
function dropGem(x, z, kind, value) {
  let g = gemPool[kind].pop();
  if (!g && kind === 'key') { const m = buildKey(); scene.add(m); g = { m, kind }; }
  if (!g && kind === 'coin') { const m = new THREE.Mesh(coinGeo, coinMat); m.scale.setScalar(1.3); m.add(glowSprite(0xffd166, 0.9)); scene.add(m); g = { m, kind }; }
  if (!g) {
    const m = new THREE.Mesh(gemGeo, gemMats[kind]);
    if (kind !== 'xp') m.scale.setScalar(POWER[kind] ? 2.8 : 1.6);
    m.add(glowSprite(POWER[kind] || (kind === 'heart' ? THEME.fx.heart : kind === 'big' ? 0x5fd0ff : THEME.fx.gem), POWER[kind] ? 1.6 : 1.1));
    scene.add(m); g = { m, kind };
  }
  const a = Math.random() * 6.28, s = Math.random() * 0.6;
  Object.assign(g, { x: x + Math.cos(a) * s, z: z + Math.sin(a) * s, value, pull: false, v: 0, y: 0.6, vy: 4 });
  g.m.visible = true;
  gems.push(g);
}

// particles: one instanced mesh, fixed pool
const PN = 700;
const pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), PN);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
pMesh.frustumCulled = false;
scene.add(pMesh);
const parts = Array.from({ length: PN }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, max: 1 }));
let pIdx = 0;
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
for (let i = 0; i < PN; i++) { _m4.makeScale(0, 0, 0); pMesh.setMatrixAt(i, _m4); pMesh.setColorAt(i, _c.set(0xffffff)); }
function burst(x, y, z, color, n = 10, speed = 6, size = 0.22, life = 0.5) {
  _c.set(color);
  for (let i = 0; i < n; i++) {
    const p = parts[pIdx]; pMesh.setColorAt(pIdx, _c); pIdx = (pIdx + 1) % PN;
    const a = Math.random() * 6.28, up = Math.random();
    const sp = speed * (0.4 + Math.random() * 0.8);
    Object.assign(p, { x, y, z, vx: Math.cos(a) * sp, vy: up * speed * 0.9 + 1, vz: Math.sin(a) * sp, s: size * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.6) });
    p.max = p.life;
  }
  pMesh.instanceColor.needsUpdate = true;
}
function updateParts(dt) {
  for (let i = 0; i < PN; i++) {
    const p = parts[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { _m4.makeScale(0, 0, 0); pMesh.setMatrixAt(i, _m4); continue; }
    p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; }
    const k = p.s * (p.life / p.max);
    _e.set(p.life * 9, p.life * 7, 0); _q.setFromEuler(_e);
    _m4.compose(_v.set(p.x, p.y, p.z), _q, _s.set(k, k, k));
    pMesh.setMatrixAt(i, _m4);
  }
  pMesh.instanceMatrix.needsUpdate = true;
}

// expanding rings (nova, boss telegraph, level up)
const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
function addRing(x, z, color, maxR, dur, follow = false, opacity = 0.9) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.1, z); scene.add(m);
  const r = { m, t: 0, dur, maxR, follow, opacity }; rings.push(r); return r;
}

// chain lightning lines
const lines = [];

// ================= trail lasso (core mechanic) =================
const TMAX = 220;
const trail = []; // {x, z, t}
let loops = 0, bestLoop = 0, chain = 0, lastLoopT = -9;
const trailGeo = new THREE.BufferGeometry();
const tPos = new Float32Array(TMAX * 6), tCol = new Float32Array(TMAX * 8);
trailGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3).setUsage(THREE.DynamicDrawUsage));
trailGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 4).setUsage(THREE.DynamicDrawUsage));
{
  const idx = [];
  for (let i = 0; i < TMAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  trailGeo.setIndex(idx);
}
const trailMesh = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
trailMesh.frustumCulled = false;
scene.add(trailMesh);
const trailCol = new THREE.Color(THEME.fx.trail);
// one-button helpers: spinning aim arrow (hold = run where it points); charge ring = slingshot power
const arrow = new THREE.Group(); scene.add(arrow);
{
  const sh = new THREE.Shape(); sh.moveTo(-0.42, 1.35); sh.lineTo(0, 2.05); sh.lineTo(0.42, 1.35); sh.lineTo(0.16, 1.42); sh.lineTo(0.16, 1.0); sh.lineTo(-0.16, 1.0); sh.lineTo(-0.16, 1.42); sh.closePath();
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);
  const head = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }));
  head.position.y = 0.12; arrow.add(head);
  const lg = new THREE.PlaneGeometry(0.12, 4.5); lg.rotateX(-Math.PI / 2); lg.translate(0, 0, 4.4);
  const line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
  line.position.y = 0.1; arrow.add(line);
  const dial = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.05, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
  dial.rotation.x = -Math.PI / 2; dial.position.y = 0.08; arrow.userData.dial = dial; scene.add(dial);
  arrow.userData.head = head; arrow.userData.line = line;
}
let aim = 0;
const charge = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 48, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
charge.rotation.x = -Math.PI / 2; charge.position.y = 0.09; scene.add(charge);
const dash = { t: 0, hold: 0, was: false };
const DASH_MIN = 0.9, DASH_FULL = 2.0; // hold seconds for weakest / strongest slingshot

let trailPulse = 0;
const head = { x: 0, z: 0 };
function drawTrail() {
  head.x = player.x; head.z = player.z;
  const n = Math.min(trail.length + 1, TMAX);
  const pt = (i) => (i >= trail.length ? head : trail[i]);
  const off = trail.length + 1 - n;
  const boost = 1 + trailPulse * 2;
  for (let i = 0; i < n; i++) {
    const p = pt(off + i), a = pt(off + Math.max(0, i - 1)), b = pt(off + Math.min(n - 1, i + 1));
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const f = (i + 1) / n, w = 0.06 + 0.22 * f, k = Math.min(1, (0.15 + f * f) * boost);
    tPos[i * 6] = p.x - dz * w; tPos[i * 6 + 1] = 0.07; tPos[i * 6 + 2] = p.z + dx * w;
    tPos[i * 6 + 3] = p.x + dz * w; tPos[i * 6 + 4] = 0.07; tPos[i * 6 + 5] = p.z - dx * w;
    for (let j = 0; j < 2; j++) { const o = i * 8 + j * 4; tCol[o] = trailCol.r; tCol[o + 1] = trailCol.g; tCol[o + 2] = trailCol.b; tCol[o + 3] = Math.min(1, k * 1.1); }
  }
  trailGeo.setDrawRange(0, Math.max(0, n - 1) * 6);
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;
  trailPulse = Math.max(0, trailPulse - 0.05);
}
function segInt(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const u = ((cx - ax) * sz - (cz - az) * sx) / den, v = ((cx - ax) * rz - (cz - az) * rx) / den;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [ax + rx * u, az + rz * u] : null;
}
function inPoly(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function updateTrail() {
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(player.x - last.x, player.z - last.z) >= 0.3) {
    trail.push({ x: player.x, z: player.z, t });
    const n = trail.length;
    if (n >= 4) {
      const A = trail[n - 2], B = trail[n - 1];
      for (let j = n - 4; j >= 0; j--) { // newest first = smallest loop that just closed
        const C = trail[j], D = trail[j + 1];
        const I = segInt(A.x, A.z, B.x, B.z, C.x, C.z, D.x, D.z);
        if (I) {
          const poly = [I, ...trail.slice(j + 1, n - 1).map((p) => [p.x, p.z])];
          trail.length = 0; trail.push({ x: player.x, z: player.z, t });
          closeLoop(poly);
          break;
        }
      }
    }
  }
  while (trail.length && t - trail[0].t > W.trailTime) trail.shift();
}
const fills = [];
function closeLoop(poly) {
  let area = 0, cx = 0, cz = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) area += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  area = Math.abs(area) / 2;
  if (area < 1.2) return;
  for (const p of poly) { cx += p[0]; cz += p[1]; }
  cx /= poly.length; cz /= poly.length;
  let n = 0;
  for (const e of enemies) {
    if (!e.alive || !inPoly(e.x, e.z, poly)) continue;
    n++;
    if (e.boss) { damageEnemy(e, e.maxHp * 0.045 * W.loopPow / W.dmgMul); e.stun = 1.3; burst(e.x, 2, e.z, THEME.fx.loop, 30, 9); }
    else if (e.def.elite) { damageEnemy(e, e.maxHp * 0.12 * W.loopPow / W.dmgMul); e.stun = 1.2; }
    else if (e.def.heavy && W.loopPow < 2) damageEnemy(e, 40 * W.loopPow);
    else { e.hp = 0; killEnemy(e); }
  }
  for (const g of gems) if (inPoly(g.x, g.z, poly)) g.pull = true;
  if (W.loopBlast) {
    const rad = Math.sqrt(area / Math.PI) + 1.5 + W.loopBlast;
    addRing(cx, cz, THEME.fx.nova, rad, 0.4);
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.x - cx, dz = e.z - cz, d = Math.hypot(dx, dz);
      if (d < rad) damageEnemy(e, 10 + 10 * W.loopBlast, dx / (d || 1), dz / (d || 1), 10);
    }
  }
  // visuals: flash-fill the loop + outline
  const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], -p[1])));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: THEME.fx.loop, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.05; scene.add(m); fills.push({ m, t: 0 });
  trailPulse = 1;
  loops++;
  if (n > 0) {
    bestLoop = Math.max(bestLoop, n);
    score += n * n * 5;
    popNum(cx, cz, n >= 3 ? `LOOP x${n}!` : `x${n}`, n >= 10 ? 'loop big' : 'loop');
    shake = Math.max(shake, Math.min(0.15 + n * 0.025, 0.8));
    if (n >= 10) hitstop = Math.max(hitstop, 0.07);
    sfx('loop', n);
    if (n >= 20) banner(`MEGA LOOP x${n}!`, '#ffd166');
    chain = t - lastLoopT < 2.5 ? chain + 1 : 1;
    lastLoopT = t;
    if (chain >= 2) {
      score += n * 10 * chain;
      for (let k = 0; k < chain; k++) dropGem(cx, cz, 'big', 3);
      popNum(cx, cz + 1.2, `CHAIN x${chain}!`, 'crit');
    }
    if (n >= 8) { const kinds = Object.keys(POWER); dropGem(cx, cz, kinds[Math.floor(Math.random() * kinds.length)], 0); }
    if (n >= 10) { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
  } else sfx('click');
}
const lineMat = new THREE.LineBasicMaterial({ color: THEME.fx.chain, transparent: true });
function lightning(pts) {
  const arr = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    for (let k = 0; k <= 6; k++) {
      const f = k / 6, j = k === 0 || k === 6 ? 0 : 0.35;
      arr.push(ax + (bx - ax) * f + (Math.random() - 0.5) * j, 0.9 + (Math.random() - 0.5) * j, az + (bz - az) * f + (Math.random() - 0.5) * j);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  const l = new THREE.Line(geo, lineMat.clone()); scene.add(l);
  lines.push({ l, t: 0.18 });
}

// floating damage numbers (DOM)
const numsEl = $('nums');
const nums = [];
const numPool = Array.from({ length: 50 }, () => { const d = document.createElement('div'); d.className = 'num'; d.style.display = 'none'; numsEl.appendChild(d); return d; });
let numIdx = 0;
function popNum(x, z, text, cls = '') {
  const d = numPool[numIdx]; numIdx = (numIdx + 1) % numPool.length;
  d.textContent = text; d.className = 'num ' + cls; d.style.display = 'block';
  const old = nums.findIndex((n) => n.d === d); if (old >= 0) nums.splice(old, 1);
  nums.push({ d, x: x + (Math.random() - 0.5) * 0.6, z, y: 1.6, t: 0.7 });
}
const _p = new THREE.Vector3();
function updateNums(dt) {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i]; n.t -= dt; n.y += dt * 2.2;
    if (n.t <= 0) { n.d.style.display = 'none'; nums.splice(i, 1); continue; }
    _p.set(n.x, n.y, n.z).project(camera);
    const sc = n.t > 0.6 ? 1 + (n.t - 0.6) * 6 : 1;
    n.d.style.transform = `translate(${(_p.x * 0.5 + 0.5) * w}px, ${(-_p.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${sc})`;
    n.d.style.opacity = Math.min(1, n.t * 4);
  }
}

// ================= combat =================
function damageEnemy(e, dmg, kx = 0, kz = 0, knock = 4) {
  if (!e.alive) return;
  const crit = Math.random() < 0.1;
  if (crit) dmg *= 2;
  dmg = Math.round(dmg * W.dmgMul);
  e.hp -= dmg; e.flash = 0.08;
  if (!e.boss) { e.kx += kx * knock; e.kz += kz * knock; }
  popNum(e.x, e.z, dmg, crit ? 'crit' : '');
  sfx('hit');
  if (e === boss) { hitstop = Math.max(hitstop, crit ? 0.04 : 0.015); updateBossBar(); }
  if (e.hp <= 0) killEnemy(e);
}
const dying = [];
function killEnemy(e) {
  e.alive = false;
  if (e.mixer || dying.length > 60) { e.root.visible = false; enemyPool[e.type].push(e); }
  else { e.dieT = 0; e.dvx = (Math.random() - 0.5) * 3 + e.kx * 0.3; e.dvz = (Math.random() - 0.5) * 3 + e.kz * 0.3; e.dvy = 5 + Math.random() * 3; dying.push(e); }
  kills++; score += e.def.xp * 10; addBounty();
  const coins = e.boss ? 30 : e.def.elite ? 15 : e.def.heavy ? 3 : Math.random() < 0.15 ? 1 : 0;
  for (let k = 0; k < coins; k++) dropGem(e.x, e.z, 'coin', 1);
  burst(e.x, 0.6, e.z, e.def.color, e.boss ? 80 : e.def.heavy ? 22 : 12, e.boss ? 14 : 7, e.boss ? 0.5 : 0.25);
  sfx('die');
  if (e.tier >= 3 && e.type !== 'mini' && e.type !== 'splitter' && !e.def.elite) for (let k = 0; k < 2; k++) spawnEnemy('mini', e.x + (k - 0.5), e.z, curHpMul).spawnT = 0.6;
  if (e.type === 'splitter') for (let k = 0; k < 3; k++) { const a = k * 2.1; spawnEnemy('mini', e.x + Math.cos(a) * 0.6, e.z + Math.sin(a) * 0.6, curHpMul).spawnT = 0.6; }
  if (e.def.elite) { sfx('bigboom'); shake = 0.7; for (let k = 0; k < 10; k++) dropGem(e.x, e.z, k < 3 ? 'heart' : 'big', 5); banner('ELITE DOWN!', '#ffd166'); }
  else if (e.def.heavy) { shake = Math.max(shake, 0.25); dropGem(e.x, e.z, 'big', 5); }
  else if (!e.boss) dropGem(e.x, e.z, 'xp', 1);
  if (!e.boss && Math.random() < 0.012) dropGem(e.x, e.z, 'heart', 0);
  if (e.boss) onBossDead(e);
  else if (e.areaBoss) onAreaBossDead(e);
}

function nearestEnemy(x, z, maxD, skip) {
  let best = null, bd = maxD * maxD;
  for (const e of enemies) {
    if (!e.alive || (skip && skip.has(e))) continue;
    const d = (e.x - x) ** 2 + (e.z - z) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// orbit blades
const orbitGroup = new THREE.Group(); scene.add(orbitGroup);
const orbitGeo = new THREE.OctahedronGeometry(0.4, 0);
const orbitMat = new THREE.MeshBasicMaterial({ color: THEME.fx.orbit });
function rebuildOrbit() {
  orbitGroup.clear();
  for (let i = 0; i < W.orbitN; i++) {
    const m = new THREE.Mesh(orbitGeo, orbitMat); m.scale.set(1, 0.4, 1.6);
    m.add(glowSprite(THEME.fx.orbit, 1.6));
    orbitGroup.add(m);
  }
}

// ================= upgrades =================
const UPG = [
  { id: 'dmg', max: 6, apply: () => (W.dmgMul += 0.25) },
  { id: 'rate', max: 6, apply: () => (W.boltCd *= 0.82) },
  { id: 'multi', max: 4, apply: () => W.multishot++ },
  { id: 'pierce', max: 3, apply: () => W.pierce++ },
  { id: 'orbit', max: 5, apply: () => { W.orbitN++; rebuildOrbit(); } },
  { id: 'nova', max: 5, apply: () => { W.novaLv++; W.novaT = 0.5; } },
  { id: 'chain', max: 5, apply: () => { W.chainLv++; W.chainT = 0.3; } },
  { id: 'speed', max: 4, apply: () => (player.speed *= 1.12) },
  { id: 'hp', max: 5, apply: () => { player.maxHp += 25; healPlayer(25); } },
  { id: 'magnet', max: 3, apply: () => (player.magnet *= 1.5) },
  { id: 'trail', max: 4, apply: () => (W.trailTime += 1.0) },
  { id: 'looppow', max: 3, apply: () => W.loopPow++ },
  { id: 'loopblast', max: 3, apply: () => W.loopBlast++ },
  { id: 'boom', max: 4, apply: () => W.boomLv++ },
  { id: 'missile', max: 5, apply: () => W.missLv++ },
  { id: 'fire', max: 4, apply: () => { W.fireLv++; trailCol.set(THEME.fx.fire); } },
  { id: 'mine', max: 4, apply: () => W.mineLv++ },
  { id: 'dashpow', max: 4, apply: () => W.dashLv++ },
  { id: 'tight', max: 3, apply: () => (W.aimSpin *= 1.2) },
];
const HEAL = { id: 'heal', max: 999, apply: () => healPlayer(player.maxHp * 0.4) };

function rollChoices() {
  const avail = UPG.filter((u) => (upLv[u.id] || 0) < u.max);
  const weighted = avail.map((u) => ({ u, w: Math.random() * ((['orbit', 'nova', 'chain', 'boom', 'missile', 'fire', 'mine'].includes(u.id) && !upLv[u.id]) ? 1.6 : 1) }));
  weighted.sort((a, b) => b.w - a.w);
  const out = weighted.slice(0, 3).map((x) => x.u);
  while (out.length < 3) out.push(HEAL);
  return out;
}
let pendingLevels = 0;
let cardSel = 0, cardTimer = null, cardOpenedAt = 0, cardChoices = [];
function highlightCard() { [...$('cards').children].forEach((c, i) => c.classList.toggle('sel', i === cardSel)); }
function openLevelUp() {
  state = 'levelup';
  input.id = null; input.hold = false;
  const cards = $('cards'); cards.innerHTML = '';
  cardOpenedAt = performance.now(); // ignore the finger that was already on screen
  cardChoices = rollChoices(); cardSel = 0;
  for (const u of cardChoices) {
    const info = THEME.upgrades[u.id], lv = upLv[u.id] || 0;
    const d = document.createElement('div');
    d.className = 'card' + (lv === 0 && u.id !== 'heal' ? ' new' : '');
    d.innerHTML = `<div class="ic">${info.icon}</div><div><b>${info.name}</b><small>${u.id === 'multi' ? `+1 ray (${W.multishot} → ${W.multishot + 1} rays)` : info.desc}</small></div><div class="lv">${u.id === 'heal' ? '+HP' : lv === 0 ? 'NEW' : 'LV ' + (lv + 1)}</div>`;
    cards.appendChild(d);
  }
  highlightCard();
  clearInterval(cardTimer);
  cardTimer = setInterval(() => { cardSel = (cardSel + 1) % cardChoices.length; highlightCard(); sfx('click'); }, 750);
  $('levelup').classList.remove('hidden');
}
function pickCard() {
  if (performance.now() - cardOpenedAt < 450) return;
  clearInterval(cardTimer);
  const u = cardChoices[cardSel];
  upLv[u.id] = (upLv[u.id] || 0) + 1; u.apply(); sfx('click'); addRelic(u.id); weaponHud();
  $('levelup').classList.add('hidden');
  pendingLevels--;
  if (pendingLevels > 0) openLevelUp(); else state = 'play';
}
function gainXp(v) {
  player.xp += v;
  while (player.xp >= player.need) {
    player.xp -= player.need; player.level++;
    player.need = Math.floor(8 + player.level * 5 + Math.pow(player.level, 1.7));
    pendingLevels++;
  }
  checkForm();
  if (pendingLevels > 0 && state === 'play') {
    sfx('level');
    addRing(player.x, player.z, P_.accent, 4, 0.5, true);
    burst(player.x, 1, player.z, P_.accent, 24, 6);
    openLevelUp();
  }
  updateHud();
}
function healPlayer(v) {
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + v);
  if (player.hp > before) popNum(player.x, player.z, '+' + Math.round(player.hp - before), 'heal');
  updateHud();
}

// ================= HUD =================
function updateHud() {
  $('hpFill').style.transform = `scaleX(${Math.max(0, player.hp / player.maxHp)})`;
  $('hpText').textContent = `${Math.ceil(Math.max(0, player.hp))} / ${player.maxHp}`;
  $('xpFill').style.transform = `scaleX(${player.xp / player.need})`;
  $('lvText').textContent = 'LV ' + player.level;
  $('kills').textContent = kills;
  $('vignette').style.opacity = player.hp / player.maxHp < 0.3 ? 0.7 : 0;
}
function updateBossBar() { if (boss) $('bossFill').style.transform = `scaleX(${Math.max(0, boss.hp / boss.maxHp)})`; }
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function banner(text, color = '#fff') {
  const b = $('banner'); b.classList.add('hidden'); void b.offsetWidth;
  b.textContent = text; b.style.color = color; b.classList.remove('hidden');
}

// ================= flow =================
function resetGame() {
  for (const e of enemies) if (e.alive) { e.alive = false; e.root.visible = false; enemyPool[e.type].push(e); }
  enemies.length = 0;
  for (const b of bullets) { b.m.visible = false; shotPools[b.kind].push(b); } bullets.length = 0;
  for (const b of ebullets) { b.m.visible = false; ebPool.push(b); } ebullets.length = 0;
  for (const g of gems) { g.m.visible = false; gemPool[g.kind].push(g); } gems.length = 0;
  for (const r of rings) scene.remove(r.m); rings.length = 0;
  const U = (k) => save.upg[k] || 0, hp0 = HERO.hp + 15 * U('hp');
  Object.assign(player, { x: 0, z: 0, hp: hp0, maxHp: hp0, speed: HERO.speed, inv: 0, magnet: 2.4 * (1 + 0.15 * U('magnet')), level: 1, xp: 0, need: 10, dead: false, slow: 0, whirl: 0, shield: 0 });
  const SH = HERO.shot;
  W = { shot: SH, shotScale: 1, shotBoom: 0, shotStun: 0, shotGold: false, knock: SH.knock, dmgMul: 1 + 0.08 * U('dmg'), boltDmg: SH.dmg, boltCd: SH.cd, boltT: 0, multishot: 1, pierce: SH.pierce, orbitN: 0, orbitA: 0, novaLv: 0, novaT: 0, chainLv: 0, chainT: 0, trailTime: 6, loopPow: 1, loopBlast: 0, boomLv: 0, boomT: 0, missLv: 0, missT: 0, fireLv: 0, fireT: 0, mineLv: 0, mineT: 0, frenzy: 0, aimSpin: 2.6, dashLv: 0 };
  for (const e of dying) { e.root.visible = false; e.root.position.y = 0; e.root.rotation.x = 0; enemyPool[e.type].push(e); } dying.length = 0;
  evoTier = 0; heroForm = 0; relics.clear(); applyForm(); showWeapon(0); weaponHud();
  lastLoopT = -9; chain = 0; dash.t = 0; dash.hold = 0; dash.was = false; player.face = 0; aim = 0;
  for (const o of projs) scene.remove(o.m); projs.length = 0;
  trailCol.set(THEME.fx.trail);
  trail.length = 0; loops = 0; bestLoop = 0;
  for (const k in upLv) delete upLv[k];
  rebuildOrbit();
  setArea(0); gate.open = false; gate.fx.visible = false; gate.guide.visible = false;
  runGold = 0; banked = false; bounty = 0; bountyGoal = 120; ticketReady = false; $('gold').textContent = 0; $('bountyFill').style.transform = 'scaleX(0)'; $('bountyFill').parentElement.classList.remove('full');
  t = 0; areaStart = 0; bossIntro = 0; kills = 0; score = 0; timeScale = 1; bossSpawned = false; bossDead = false; boss = null; endless = false; spawnAcc = 0; firedEvents.clear(); pendingLevels = 0;
  hero.root.visible = true; hero.root.rotation.set(0, 0, 0); hero.body.position.y = 0;
  if (hero.play) hero.play(hero.cfg.idle, 0);
  $('bossBar').classList.add('hidden'); setIntense(false);
  updateHud();
}
function startGame() {
  initAudio(); startMusic(); sfx('click');
  resetGame();
  ['menu', 'over', 'levelup', 'paused', 'scratch', 'shop'].forEach((id) => $(id).classList.add('hidden'));
  $('hud').classList.remove('hidden');
  state = 'play';
  banner(THEME.hint, P_.accent);
}
function gameOver(win) {
  state = 'over';
  $('goHint').classList.add('hidden');
  input.id = null; input.hold = false;
  bankGold();
  const best = Math.max(score, +localStorage.getItem('best') || 0);
  localStorage.setItem('best', best);
  $('overTitle').textContent = win ? THEME.winTitle : THEME.loseTitle;
  $('stats').innerHTML = `Time <b>${fmt(t)}</b><br>Kills <b>${kills}</b><br>Level <b>${player.level}</b><br>Score <b>${score}</b><br>Gold <b>+${runGold}</b> (bank ${localStorage.getItem('gold')})<br>Best <b>${best}</b>`;
  $('endlessBtn').classList.toggle('hidden', !win);
  $('over').classList.remove('hidden');
}
function togglePause() {
  if (state === 'play') { state = 'paused'; $('paused').classList.remove('hidden'); input.id = null; input.hold = false; }
  else if (state === 'paused') { state = 'play'; $('paused').classList.add('hidden'); initAudio(); }
}
$('startBtn').addEventListener('click', startGame);
// ---------- shop: buy/select heroes, permanent upgrades ----------
let shopFrom = 'menu';
const price = (k, lv) => Math.round(THEME.shop[k].base * Math.pow(lv + 1, 1.5));
function heroLine() { $('heroLine').textContent = `${HERO.icon} ${HERO.name} — ${HERO.skill} · 🪙 ${save.gold}`; }
function renderShop() {
  $('shopGold').textContent = `🪙 ${save.gold} gold`;
  $('shopHeroes').innerHTML = Object.entries(THEME.heroes).map(([id, h]) => {
    const own = save.owned.includes(id), sel = save.hero === id;
    const tag = sel ? '<span class="tag own">PLAYING</span>' : own ? '<span class="tag own">SELECT</span>' : `<span class="tag ${save.gold < h.price ? 'off' : ''}">🪙 ${h.price}</span>`;
    return `<div class="sc ${sel ? 'sel' : ''}" data-hero="${id}"><div class="ic">${h.icon}</div><div><b>${h.name} · ${h.skill}</b><small>${h.skillDesc} · HP ${h.hp}</small><small class="evo">${h.evo.join(' → ')}</small></div>${tag}</div>`;
  }).join('');
  $('shopUpg').innerHTML = Object.entries(THEME.shop).map(([k, u]) => {
    const lv = save.upg[k] || 0, max = lv >= u.max, pr = price(k, lv);
    return `<div class="sc" data-upg="${k}"><div class="ic">${u.icon}</div><div><b>${u.name} <small style="display:inline">LV ${lv}/${u.max}</small></b><small>${u.desc}</small></div><span class="tag ${max || save.gold < pr ? 'off' : ''}">${max ? 'MAX' : '🪙 ' + pr}</span></div>`;
  }).join('');
}
function openShop(from) { shopFrom = from; $(from).classList.add('hidden'); renderShop(); $('shop').classList.remove('hidden'); }
$('shopBtn').addEventListener('click', () => openShop('menu'));
$('shopBtn2').addEventListener('click', () => openShop('over'));
$('shopBack').addEventListener('click', () => { $('shop').classList.add('hidden'); $(shopFrom).classList.remove('hidden'); heroLine(); });
$('shop').addEventListener('click', async (e) => {
  const c = e.target.closest('.sc'); if (!c) return;
  initAudio();
  if (c.dataset.hero) {
    const id = c.dataset.hero, h = THEME.heroes[id];
    if (!save.owned.includes(id)) { if (save.gold < h.price) { sfx('hurt'); return; } save.gold -= h.price; save.owned.push(id); sfx('level'); }
    if (save.hero !== id) { save.hero = id; save.write(); renderShop(); await setHero(id); sfx('click'); }
  } else if (c.dataset.upg) {
    const k = c.dataset.upg, lv = save.upg[k] || 0;
    if (lv >= THEME.shop[k].max || save.gold < price(k, lv)) { sfx('hurt'); return; }
    save.gold -= price(k, lv); save.upg[k] = lv + 1; sfx('level');
  }
  save.write(); renderShop();
});
heroLine();
$('retryBtn').addEventListener('click', startGame);
$('resumeBtn').addEventListener('click', togglePause);
$('endlessBtn').addEventListener('click', () => { endless = true; endlessAt = t; state = 'play'; $('over').classList.add('hidden'); banner('ENDLESS MODE', '#ffd166'); });
$('muteBtn').textContent = isMuted() ? '🔇' : '🔊';
$('muteBtn').addEventListener('click', (e) => { e.stopPropagation(); initAudio(); $('muteBtn').textContent = toggleMute() ? '🔇' : '🔊'; });
$('bestMenu').textContent = localStorage.getItem('best') ? 'Best score: ' + localStorage.getItem('best') : '';

// ================= director =================
let spawnAcc = 0, curHpMul = 1, endlessAt = 0, bossIntro = 0;
const firedEvents = new Set();
function spawnPoint(minD = 15, maxD = 18) {
  const a = Math.random() * 6.28, d = minD + Math.random() * (maxD - minD);
  let x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d;
  const l = Math.hypot(x, z);
  if (l > R - 1) { x *= (R - 1) / l; z *= (R - 1) / l; }
  return [x, z];
}
function director(dt) {
  const hpMul = curHpMul = 1 + t / 110 + (endless ? Math.max(0, t - endlessAt) / 40 : 0);
  // scripted swarm rings
  for (const k in THEME.waveBanners) {
    if (t >= +k && !firedEvents.has(k)) {
      firedEvents.add(k); banner(THEME.waveBanners[k], '#ff7a8a'); sfx('warn');
      const n = 14 + Math.floor(+k / 12);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28, x = player.x + Math.cos(a) * 13, z = player.z + Math.sin(a) * 13;
        if (Math.hypot(x, z) < R - 0.5) spawnEnemy(+k > 120 ? 'runner' : 'grunt', x, z, hpMul);
      }
    }
  }
  const areaT = t - areaStart, A = THEME.areas[area];
  const tier = Math.min(3, area + (areaT >= 55 ? 1 : 0));
  if (evoTier < tier) evolveBugs(tier);
  if (!bossSpawned && areaT >= THEME.areaBossAt) {
    bossSpawned = true;
    let x = player.x + (Math.random() - 0.5) * 4, z = player.z - 7; // up the screen, in view
    const l = Math.hypot(x, z); if (l > R - 3) { x *= (R - 3) / l; z *= (R - 3) / l; }
    bossIntro = 2.2; timeScale = 0.35;
    addRing(x, z, 0xff3d6e, 7, 1.2); burst(x, 0.3, z, 0x6a5a4a, 40, 8, 0.4, 1);
    boss = spawnEnemy(A.boss, x, z, A.boss === 'boss' ? 1 : hpMul);
    if (A.boss !== 'boss') boss.areaBoss = true;
    $('bossName').textContent = A.bossName;
    $('bossBar').classList.remove('hidden'); updateBossBar();
    banner('⚠ ' + A.bossName + ' ⚠', '#ff5b5b'); sfx('boss'); shake = 0.6; setIntense(true);
  }
  let rate = Math.min(0.8 + t * 0.04, 8);
  if (boss && boss.alive) rate *= 0.35;
  if (gate.open) rate *= 0.6;
  if (endless) rate = Math.min(6 + Math.max(0, t - endlessAt) * 0.06, 14);
  spawnAcc += rate * dt;
  for (const at of [50, 95, 140, 200]) if (t >= at && !firedEvents.has('pack' + at)) { // wolf pack from one side
    firedEvents.add('pack' + at); banner(THEME.enemies.wolf.intro, '#cfd3e0'); sfx('warn');
    const a = Math.random() * 6.28;
    for (let k = 0; k < 5 + Math.floor(at / 60); k++) {
      let x = player.x + Math.cos(a) * 16 + (Math.random() - 0.5) * 4, z = player.z + Math.sin(a) * 16 + (Math.random() - 0.5) * 4;
      const l = Math.hypot(x, z); if (l > R - 1) { x *= (R - 1) / l; z *= (R - 1) / l; }
      spawnEnemy('wolf', x, z, hpMul);
    }
  }
  while (spawnAcc >= 1 && enemies.length < 220) {
    spawnAcc -= 1;
    const r = Math.random();
    const table = [['grunt', 10]];
    if (t > 25) table.push(['runner', 3 + t / 60]);
    if (t > 40) table.push(['dasher', 2]);
    if (t > 55) table.push(['spitter', 1.6]);
    if (t > 60) table.push(['tank', 1 + t / 120]);
    if (t > 75) table.push(['eraser', 1.3]);
    if (t > 90) table.push(['splitter', 1.6]);
    if (t > 25) table.push(['bat', 1.5]);
    if (t > 30) table.push(['snake', 2]);
    if (t > 45) table.push(['ghost', 1.5]);
    if (t > 60) table.push(['skeleton', 3]);
    if (t > 80) table.push(['shaman', 1.2]);
    if (t > 100) table.push(['bull', 1]);
    if (t > 120) table.push(['knight', 1]);
    let pick = r * table.reduce((s, x) => s + x[1], 0), type = 'grunt';
    for (const [k, w] of table) { pick -= w; if (pick <= 0) { type = k; break; } }
    const intro = THEME.enemies[type].intro;
    if (intro && !firedEvents.has('see_' + type)) { firedEvents.add('see_' + type); if (type !== 'grunt') banner(intro, '#' + new THREE.Color(THEME.enemies[type].color).getHexString()); }
    const [x, z] = spawnPoint();
    spawnEnemy(type, x, z, hpMul);
  }
  if (spawnAcc > 1) spawnAcc = 1;
}
function onBossDead(e) {
  bossDead = true; ticketReady = false; shake = 1.2; timeScale = 0.25; sfx('bigboom');
  addRing(e.x, e.z, THEME.boss.color, 16, 0.9);
  for (let i = 0; i < 25; i++) dropGem(e.x, e.z, i < 3 ? 'heart' : 'big', 5);
  for (const o of enemies) if (o.alive && o !== e) killEnemy(o);
  $('bossBar').classList.add('hidden'); setIntense(false);
  score += 5000;
  banner('BOSS DOWN!', '#ffd166');
  setTimeout(() => { timeScale = 1; if (state === 'play') gameOver(true); }, 2200);
}

// ================= gold + bounty meter -> lucky scratch ticket =================
let runGold = 0, banked = false, bounty = 0, bountyGoal = 120, ticketReady = false;
const coinMat = new THREE.MeshToonMaterial({ color: 0xffc83d, emissive: 0xffa000, emissiveIntensity: 0.35 });
const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14).rotateX(Math.PI / 2);
function addGold(v) { runGold = Math.round((runGold + v) * 10) / 10; $('gold').textContent = Math.floor(runGold); }
function bankGold() { if (banked) return; banked = true; save.gold = save.gold + Math.floor(runGold); }
function addBounty() {
  if (ticketReady || bossDead) return;
  bounty++;
  if (bounty >= bountyGoal) { ticketReady = true; $('bountyFill').parentElement.classList.add('full'); banner('🎟️ LUCKY TICKET!', '#ffd166'); sfx('level'); }
  $('bountyFill').style.transform = `scaleX(${Math.min(1, bounty / bountyGoal)})`;
}
const PRIZES = [
  { sym: '💰', w: 6, text: 'JACKPOT! +100 gold', apply: () => addGold(100) },
  { sym: '⭐', w: 16, text: 'FREE UPGRADE!', apply: () => { pendingLevels++; } },
  { sym: '❤️', w: 20, text: 'FULL HEAL!', apply: () => healPlayer(player.maxHp) },
  { sym: '⚡', w: 20, text: 'POWER UP!', apply: () => { const k = Object.keys(POWER); usePower(k[Math.floor(Math.random() * k.length)]); } },
  { sym: '🪙', w: 24, text: '+25 gold', apply: () => addGold(25) },
];
const NONE = { sym: null, w: 34, text: 'No match… +5 gold', apply: () => addGold(5) };
const sc = { prize: null, cells: [], revealed: false, scratched: new Set() };
const foil = $('foil'), fctx = foil.getContext('2d');
function drawFoil() {
  fctx.globalCompositeOperation = 'source-over';
  const g = fctx.createLinearGradient(0, 0, 300, 300);
  g.addColorStop(0, '#d9dde8'); g.addColorStop(0.5, '#9aa3b8'); g.addColorStop(1, '#e8ecf5');
  fctx.fillStyle = g; fctx.fillRect(0, 0, 300, 300);
  fctx.fillStyle = '#ffffff55'; fctx.font = 'bold 22px sans-serif'; fctx.textAlign = 'center';
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) fctx.fillText('?', 50 + x * 100, 58 + y * 100);
}
function openScratch() {
  ticketReady = false; bounty = 0; bountyGoal += 80;
  $('bountyFill').style.transform = 'scaleX(0)'; $('bountyFill').parentElement.classList.remove('full');
  state = 'scratch'; input.id = null; input.hold = false;
  // pick the prize first, then build a grid where only that symbol appears 3 times
  const all = [...PRIZES, NONE]; let r = Math.random() * all.reduce((s, p) => s + p.w, 0);
  sc.prize = all.find((p) => (r -= p.w) <= 0) || NONE;
  const syms = PRIZES.map((p) => p.sym), grid = [];
  if (sc.prize.sym) grid.push(sc.prize.sym, sc.prize.sym, sc.prize.sym);
  const count = (s) => grid.filter((x) => x === s).length;
  while (grid.length < 9) { const s = syms[Math.floor(Math.random() * syms.length)]; if (s !== sc.prize.sym && count(s) < 2) grid.push(s); }
  for (let i = grid.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [grid[i], grid[j]] = [grid[j], grid[i]]; }
  $('cells').innerHTML = grid.map((s) => `<div>${s}</div>`).join('');
  sc.cells = grid; sc.revealed = false; sc.scratched.clear();
  drawFoil(); foil.style.opacity = 1;
  $('prize').classList.add('hidden'); $('collectBtn').classList.add('hidden'); $('revealBtn').classList.remove('hidden');
  $('scratchSub').textContent = 'Scratch it! Match 3 to win';
  $('scratch').classList.remove('hidden'); sfx('level');
}
function scratchAt(e) {
  if (sc.revealed) return;
  const b = foil.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 300, y = (e.clientY - b.top) / b.height * 300;
  fctx.globalCompositeOperation = 'destination-out';
  fctx.beginPath(); fctx.arc(x, y, 26, 0, Math.PI * 2); fctx.fill();
  sc.scratched.add(Math.floor(x / 30) + ',' + Math.floor(y / 30));
  if (Math.random() < 0.3) sfx('click');
  if (sc.scratched.size >= 55) revealTicket();
}
let scratching = false;
foil.addEventListener('pointerdown', (e) => { scratching = true; foil.setPointerCapture(e.pointerId); scratchAt(e); });
foil.addEventListener('pointermove', (e) => { if (scratching) scratchAt(e); });
foil.addEventListener('pointerup', () => (scratching = false));
function revealTicket() {
  if (sc.revealed) return;
  sc.revealed = true; foil.style.opacity = 0;
  [...$('cells').children].forEach((d, i) => d.classList.toggle('win', sc.cells[i] === sc.prize.sym));
  $('prize').textContent = sc.prize.text; $('prize').classList.remove('hidden');
  $('revealBtn').classList.add('hidden'); $('collectBtn').classList.remove('hidden');
  $('scratchSub').textContent = sc.prize.sym ? 'MATCH 3!' : 'Better luck next ticket';
  sfx(sc.prize.sym ? 'level' : 'click');
}
$('revealBtn').addEventListener('click', revealTicket);
$('collectBtn').addEventListener('click', () => {
  $('scratch').classList.add('hidden');
  state = 'play';
  sc.prize.apply(); sfx('heal');
  burst(player.x, 1.2, player.z, 0xffd166, 30, 7, 0.3, 0.7);
  if (pendingLevels > 0) openLevelUp();
});

// ================= world: areas, boss key -> gate -> next area, time-of-day drift, ambient motes =================
let area = 0, areaStart = 0;
const gate = { open: false, i: 0, fx: new THREE.Group(), guide: null };
{
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.2, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 7; gate.fx.add(beam, glowSprite(0xffd166, 7));
  gate.fx.children[1].position.y = 1.5; gate.fx.visible = false; scene.add(gate.fx);
  const sh = new THREE.Shape(); sh.moveTo(-0.35, 0); sh.lineTo(0, 0.7); sh.lineTo(0.35, 0); sh.lineTo(0.12, 0.08); sh.lineTo(0, -0.1); sh.lineTo(-0.12, 0.08); sh.closePath();
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);
  gate.guide = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide, depthWrite: false, transparent: true }));
  gate.guide.visible = false; scene.add(gate.guide);
}
function buildKey() {
  const gold = new THREE.MeshToonMaterial({ color: 0xffc83d, emissive: 0xffa000, emissiveIntensity: 0.45 });
  const k = new THREE.Group();
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 20), gold); bow.position.y = 0.45;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 8), gold); shaft.position.y = -0.2;
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.08), gold); t1.position.set(0.12, -0.45, 0);
  const t2 = t1.clone(); t2.position.y = -0.3;
  k.add(bow, shaft, t1, t2, glowSprite(0xffd166, 2.6));
  k.scale.setScalar(1.5);
  return k;
}
function onAreaBossDead(e) {
  boss = null; $('bossBar').classList.add('hidden'); setIntense(false);
  dropGem(e.x, e.z, 'key', 0);
  score += 1500; shake = 0.9; timeScale = 0.35; setTimeout(() => { timeScale = 1; }, 900);
  banner('🗝️ THE GIANT FELL! GRAB THE KEY!', '#ffd166');
}
function openGate() {
  gate.open = true; gate.i = Math.floor(Math.random() * world.gates.length);
  const g = world.gates[gate.i];
  gate.fx.position.set(g.x, 0, g.z); gate.fx.visible = true; gate.guide.visible = true;
  sfx('level'); sfx('heal'); shake = Math.max(shake, 0.4);
  banner('🚪 KEY GOT! A GATE OPENED — FOLLOW THE ARROW', '#ffd166');
}
function setArea(n) {
  area = n; areaStart = t; bossSpawned = false; boss = null; gate.open = false; gate.fx.visible = false; gate.guide.visible = false;
  world.areas.forEach((a, i) => (a.group.visible = i === n));
  motes.mat.color.set(THEME.areas[n].mote);
  applyLight(0);
}
function warpNext() {
  state = 'warp'; input.id = null; input.hold = false;
  sfx('boss'); const f = $('flash'); f.style.opacity = 1;
  setTimeout(() => {
    let xp = 0;
    for (const e of enemies) if (e.alive) { e.alive = false; e.root.visible = false; enemyPool[e.type].push(e); } enemies.length = 0;
    for (const b of ebullets) { b.m.visible = false; ebPool.push(b); } ebullets.length = 0;
    for (const g of gems) { if (g.kind === 'xp' || g.kind === 'big') xp += g.value; if (g.kind === 'coin') addGold(g.value); g.m.visible = false; gemPool[g.kind].push(g); } gems.length = 0;
    player.x = 0; player.z = 0; trail.length = 0;
    setArea(area + 1);
    $('bossBar').classList.add('hidden');
    f.style.opacity = 0; state = 'play';
    banner(`AREA ${area + 1}: ${THEME.areas[area].name}`, '#ffd166');
    healPlayer(player.maxHp * 0.25);
    if (xp) gainXp(xp);
  }, 500);
}
const _ca = new THREE.Color(), _cb = new THREE.Color();
function applyLight(k) {
  const A = THEME.areas[area], a = A.light, b = A.night;
  const mix = (x, y) => _ca.set(x).lerp(_cb.set(y), k);
  scene.background.copy(mix(a.bg, b.bg)); scene.fog.color.copy(scene.background);
  hemi.color.copy(mix(a.sky, b.sky)); hemi.groundColor.copy(mix(a.ground, b.ground)); hemi.intensity = a.hemi + (b.hemi - a.hemi) * k;
  sun.color.copy(mix(a.sun, b.sun)); sun.intensity = a.sunI + (b.sunI - a.sunI) * k;
  for (const s of world.areas[area].glows) s.scale.setScalar(s.userData.base * (0.75 + 0.7 * k));
}
// ambient motes: fireflies (graveyard), falling leaves (woods), rising embers (crypt)
const motes = { list: [], mat: new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) };
for (let i = 0; i < 60; i++) { const s = new THREE.Sprite(motes.mat); s.position.set((Math.random() - 0.5) * 28, Math.random() * 6, (Math.random() - 0.5) * 28); s.userData.p = Math.random() * 6.28; scene.add(s); motes.list.push(s); }
function updateWorld(dt) {
  const k = Math.min(1, (t - areaStart) / 100);
  applyLight(k);
  sun.position.set(player.x + 6 - 10 * k, 12 - 3 * k, player.z + 5); sun.target.position.set(player.x, 0, player.z);
  for (const s of motes.list) {
    const p = s.userData.p += dt;
    if (area === 0) { s.position.x += Math.sin(p * 0.7) * dt * 0.8; s.position.z += Math.cos(p * 0.5) * dt * 0.8; s.position.y = 0.6 + Math.sin(p * 0.4) * 0.5 + (p % 3) * 0.3; s.scale.setScalar(0.25 + Math.max(0, Math.sin(p * 3)) * 0.35); }
    else if (area === 1) { s.position.y -= dt * 1.2; s.position.x += Math.sin(p * 2) * dt * 1.5; s.scale.setScalar(0.3); if (s.position.y < 0) s.position.y = 6; }
    else { s.position.y += dt * (1 + (p % 1)); s.position.x += Math.sin(p * 3) * dt * 0.5; s.scale.setScalar(0.2 + (p % 0.5)); if (s.position.y > 6) s.position.y = 0; }
    for (const ax of ['x', 'z']) { const d = s.position[ax] - player[ax]; if (Math.abs(d) > 14) s.position[ax] -= Math.sign(d) * 28; }
  }
  const key = gems.find((g) => g.kind === 'key'), gh = $('goHint');
  if (key) { gh.classList.remove('hidden'); gh.textContent = `🗝️ GRAB THE KEY! ${Math.round(Math.hypot(key.x - player.x, key.z - player.z))}m`; }
  else if (gate.open) { const g = world.gates[gate.i]; gh.classList.remove('hidden'); gh.textContent = `🚪 RUN TO THE GOLDEN GATE ➜ ${Math.max(0, Math.round(Math.hypot(g.x - player.x, g.z - player.z) - 3))}m`; }
  else gh.classList.add('hidden');
  if (gate.open) {
    const g = world.gates[gate.i], dx = g.x - player.x, dz = g.z - player.z, d = Math.hypot(dx, dz);
    gate.fx.children[0].material.opacity = 0.3 + Math.sin(t * 6) * 0.12; gate.fx.children[0].rotation.y += dt;
    if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) addRing(g.x, g.z, 0xffd166, 4, 0.6);
    const a = Math.atan2(dx, dz);
    gate.guide.position.set(player.x + Math.sin(a) * 2.7, 0.15, player.z + Math.cos(a) * 2.7); gate.guide.rotation.y = a;
    gate.guide.scale.setScalar(2.4 + Math.sin(t * 8) * 0.25);
    if (d < 4 && area < THEME.areas.length - 1) warpNext();
  }
}
setArea(0);

// ================= update =================
function update(dt) {
  if (ticketReady && !player.dead) { openScratch(); return; }
  t += dt;
  // ---- player ----
  if (!player.dead) {
    const hold = input.hold || keys.Space;
    const hh = $('holdHint');
    if (t < 10) { hh.classList.remove('hidden'); hh.textContent = hold ? (dash.hold >= DASH_MIN ? '🚀 RELEASE = DASH!' : '🏃 RUNNING… release to stop') : '👆 HOLD = RUN where the arrow points'; }
    else if (hold && dash.hold >= DASH_MIN && t < 40) { hh.classList.remove('hidden'); hh.textContent = '🚀 RELEASE = DASH!'; }
    else hh.classList.add('hidden');
    if (!hold && dash.t <= 0) aim += W.aimSpin * dt; // arrow keeps spinning while you stand still
    if (hold || dash.t > 0) player.face = aim;
    else { let d = aim - player.face; d = Math.atan2(Math.sin(d), Math.cos(d)); player.face += d * Math.min(1, dt * 10); }
    if (hold) dash.hold += dt;
    else if (dash.was) { // release = slingshot when charged
      if (dash.hold >= DASH_MIN) {
        const p = Math.min(1, (dash.hold - DASH_MIN) / (DASH_FULL - DASH_MIN));
        dash.t = 0.22 + 0.25 * p; dash.pow = p; player.inv = Math.max(player.inv, dash.t + 0.15);
        shake = Math.max(shake, 0.25 + p * 0.3); sfx('throw'); sfx('cut');
        addRing(player.x, player.z, 0xffe14d, 4 + p * 4, 0.35);
        burst(player.x, 0.5, player.z, 0xffe14d, 10 + Math.round(p * 14), 7, 0.25, 0.45);
        heroSkill('start');
      }
      dash.hold = 0;
    }
    dash.was = hold;
    const dashing = dash.t > 0;
    if (dashing) {
      dash.t -= dt;
      if (dash.t <= 0) heroSkill('end');
      if (dash.t <= 0 && W.dashLv > 0) { // Slingshot+: shockwave where the dash ends
        const rr = 2.5 + W.dashLv;
        addRing(player.x, player.z, 0xffe14d, rr, 0.35); sfx('boom'); shake = Math.max(shake, 0.4);
        for (const e of enemies) if (e.alive) { const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz); if (d < rr) damageEnemy(e, 25 * W.dashLv, dx / (d || 1), dz / (d || 1), 10); }
      }
      for (const e of enemies) if (e.alive && !e.dashHit && Math.hypot(e.x - player.x, e.z - player.z) < 1.6) {
        e.dashHit = true; setTimeout(() => (e.dashHit = false), 500);
        damageEnemy(e, (30 + 50 * dash.pow) * (1 + 0.6 * W.dashLv), Math.sin(player.face), Math.cos(player.face), 8);
      }
      if (Math.random() < 0.6) burst(player.x, 0.4, player.z, 0xffe14d, 1, 2, 0.2, 0.3);
    }
    const moving = hold || dashing;
    player.slow = Math.max(0, (player.slow || 0) - dt);
    const sp = moving ? player.speed * (dashing ? 2.6 + dash.pow : player.slow > 0 ? 0.5 : 1) : 0;
    const mx = Math.sin(aim), mz = Math.cos(aim);
    player.x += mx * sp * dt; player.z += mz * sp * dt;
    // aim arrow
    arrow.position.set(player.x, 0, player.z); arrow.rotation.y = aim;
    arrow.userData.dial.position.x = player.x; arrow.userData.dial.position.z = player.z;
    arrow.userData.head.material.color.set(hold ? P_.accent : 0xffffff);
    arrow.userData.line.material.opacity = hold ? 0.55 : 0.3;
    arrow.scale.setScalar(hold ? 1.1 : 1 + Math.sin(t * 8) * 0.04);
    const cp = dash.hold < DASH_MIN ? dash.hold / DASH_MIN * 0.4 : 0.4 + 0.6 * Math.min(1, (dash.hold - DASH_MIN) / (DASH_FULL - DASH_MIN));
    charge.position.x = player.x; charge.position.z = player.z;
    charge.scale.setScalar(0.6 + cp * 0.9 + (cp >= 1 ? Math.sin(t * 30) * 0.08 : 0));
    charge.material.opacity = hold ? 0.15 + cp * 0.7 : Math.max(0, charge.material.opacity - dt * 4);
    charge.material.color.set(dash.hold >= DASH_MIN ? (cp >= 1 ? 0xff7a2f : 0xffe14d) : 0xffffff);
    const pl = Math.hypot(player.x, player.z);
    if (pl > R - 0.6) { player.x *= (R - 0.6) / pl; player.z *= (R - 0.6) / pl; } // arena edge
    hero.root.position.set(player.x, 0, player.z);
    hero.root.rotation.y = player.face;
    hero.root.scale.setScalar(FORMS[heroForm].scale);
    if (hero.play) hero.play(moving ? hero.cfg.run : hero.cfg.idle);
    else {
      const bob = moving ? Math.abs(Math.sin(t * 16)) * 0.12 : Math.sin(t * 3) * 0.03;
      hero.body.position.y = bob;
      hero.body.rotation.x = moving ? 0.18 : 0;
    }
    player.inv -= dt;
    hero.root.visible = player.inv > 0 ? Math.floor(t * 20) % 2 === 0 : true;
    updateTrail();
    updateHeroFx(dt);
    if (player.whirl > 0) { // Barbarian whirlwind
      player.whirl -= dt; hero.root.rotation.y = t * 25; W.whirlT = (W.whirlT || 0) - dt;
      if (W.whirlT <= 0) {
        W.whirlT = 0.15; addRing(player.x, player.z, 0xffb36b, 3.3, 0.2, true, 0.7);
        for (const e of enemies) if (e.alive) { const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz); if (d < 3.3 + e.def.r) damageEnemy(e, 10 + 5 * heroForm, dx / (d || 1), dz / (d || 1), 6); }
      }
    }
    player.shield -= dt; shieldMesh.visible = player.shield > 0;
    if (shieldMesh.visible) { shieldMesh.position.set(player.x, 1, player.z); shieldMesh.material.opacity = 0.25 + Math.sin(t * 12) * 0.08; }
  }

  // ---- weapons ----
  W.boltT -= dt;
  if (W.boltT <= 0 && !player.dead) {
    const target = nearestEnemy(player.x, player.z, 13);
    if (target) {
      W.boltT = W.frenzy > 0 ? W.boltCd / 3 : W.boltCd;
      const base = Math.atan2(target.x - player.x, target.z - player.z);
      const shots = W.multishot + (W.frenzy > 0 ? 2 : 0);
      for (let i = 0; i < shots; i++) {
        const a = base + (i - (shots - 1) / 2) * 0.16;
        fire(player.x, player.z, Math.sin(a), Math.cos(a), W.shot.speed, W.boltDmg, W.pierce);
      }
      sfx('shoot');
    }
  }
  if (W.orbitN > 0) {
    W.orbitA += dt * 3.4;
    const rad = 2.5;
    orbitGroup.children.forEach((m, i) => {
      const a = W.orbitA + (i / W.orbitN) * Math.PI * 2;
      m.position.set(player.x + Math.cos(a) * rad, 0.8, player.z + Math.sin(a) * rad);
      m.rotation.y = -a;
    });
    for (const e of enemies) {
      if (!e.alive) continue;
      e.orbitCd -= dt;
      if (e.orbitCd > 0) continue;
      for (const m of orbitGroup.children) {
        const dx = e.x - m.position.x, dz = e.z - m.position.z;
        if (dx * dx + dz * dz < (e.def.r + 0.45) ** 2) {
          const l = Math.hypot(e.x - player.x, e.z - player.z) || 1;
          damageEnemy(e, 9 + upLv.orbit * 2, (e.x - player.x) / l, (e.z - player.z) / l, 6);
          e.orbitCd = 0.45; break;
        }
      }
    }
  }
  if (W.novaLv > 0) {
    W.novaT -= dt;
    if (W.novaT <= 0) {
      W.novaT = 3.4 - W.novaLv * 0.3;
      const rad = 3.4 + W.novaLv * 0.55, dmg = 14 + W.novaLv * 7;
      addRing(player.x, player.z, THEME.fx.nova, rad, 0.35, true);
      sfx('nova');
      for (const e of enemies) {
        if (!e.alive) continue;
        const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
        if (d < rad + e.def.r) damageEnemy(e, dmg, dx / (d || 1), dz / (d || 1), 12);
      }
    }
  }
  if (W.chainLv > 0) {
    W.chainT -= dt;
    if (W.chainT <= 0) {
      const first = nearestEnemy(player.x, player.z, 9);
      if (first) {
        W.chainT = 2.3 - W.chainLv * 0.22;
        const hit = new Set([first]), pts = [[player.x, player.z], [first.x, first.z]];
        let cur = first;
        for (let j = 0; j < 1 + W.chainLv; j++) {
          const n = nearestEnemy(cur.x, cur.z, 5.5, hit);
          if (!n) break;
          hit.add(n); pts.push([n.x, n.z]); cur = n;
        }
        lightning(pts); sfx('zap');
        for (const e of hit) { burst(e.x, 0.9, e.z, THEME.fx.chain, 4, 4, 0.15, 0.3); damageEnemy(e, 18 + W.chainLv * 6); }
      }
    }
  }

  updateWeapons2(dt);
  if (W.frenzy > 0) { W.frenzy -= dt; if (Math.random() < 0.4) burst(player.x, 1.2, player.z, POWER.frenzy, 1, 3, 0.18, 0.4); }

  // ---- bullets ----
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
    b.m.position.set(b.x, 0.8, b.z);
    if (b.kind === 'axe') b.m.rotation.x += dt * 22;
    let dead = b.life <= 0;
    if (!dead) for (const e of enemies) {
      if (!e.alive || b.hit.has(e)) continue;
      const dx = e.x - b.x, dz = e.z - b.z, rr = e.def.r + 0.25 * W.shotScale * (b.kind === 'wave' ? 3 : 1);
      if (dx * dx + dz * dz < rr * rr) {
        b.hit.add(e);
        const sp = Math.hypot(b.vx, b.vz);
        burst(b.x, 0.8, b.z, W.shotGold ? 0xffd166 : W.shot.color, 3, 3, 0.12, 0.25);
        damageEnemy(e, b.dmg, b.vx / sp, b.vz / sp, W.knock);
        if (W.shotStun) e.stun = Math.max(e.stun, W.shotStun);
        if (W.shotBoom) explode(b.x, b.z, W.shotBoom, b.dmg * 0.6, W.shot.color);
        if (b.pierce-- <= 0) { dead = true; break; }
      }
    }
    if (dead) { b.m.visible = false; shotPools[b.kind].push(b); bullets.splice(i, 1); }
  }
  for (let i = ebullets.length - 1; i >= 0; i--) {
    const b = ebullets[i];
    b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
    b.m.position.set(b.x, 1, b.z);
    let dead = b.life <= 0 || Math.hypot(b.x, b.z) > R + 2;
    if (!dead && !player.dead && (b.x - player.x) ** 2 + (b.z - player.z) ** 2 < 0.6) { if (b.web) { player.slow = 1.8; popNum(player.x, player.z, 'SLOWED', 'crit'); sfx('cut'); } else hurtPlayer(b.dmg); dead = true; }
    if (dead) { b.m.visible = false; ebPool.push(b); ebullets.splice(i, 1); }
  }

  // ---- enemies ----
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    if (e.emerge > 0) { // climbing out of a portal: harmless, can't move
      e.emerge -= dt; const k = 1 - Math.max(0, e.emerge) / EMERGE;
      e.root.position.set(e.x, -1.6 * (1 - k) * (1 - k), e.z); e.root.scale.setScalar((0.4 + 0.6 * k) * e.size);
      e.root.rotation.y += dt * 6;
      if (e.mixer) e.mixer.update(dt);
      continue;
    }
    e.spawnT = Math.min(1, e.spawnT + dt * 4);
    if (e.tier >= 2 && !e.enraged && !e.boss && e.hp < e.maxHp * 0.5) { e.enraged = true; e.speed *= 1.6; e.flash = 0.4; burst(e.x, 1, e.z, 0xff3355, 6, 4, 0.2, 0.4); }
    let dx = player.x - e.x, dz = player.z - e.z;
    const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    let sp = e.speed;
    if (e.boss) sp = bossAI(e, dt, dx, dz, d);
    else if (e.stun > 0) { e.stun -= dt; sp = 0; }
    else if (e.type === 'dasher' || e.def.charger) sp = dasherAI(e, dt, d);
    else if (e.def.shooter) {
      sp = d < 5 ? -sp * 0.7 : d < 7.5 ? 0 : sp;
      e.atk -= dt;
      if (e.atk <= 0 && d < 11) { e.atk = 2.8; skillPop(e, e.def.spread ? '🔮' : '💧'); const n = e.def.spread || 1; for (let k = 0; k < n; k++) { const a = Math.atan2(dx, dz) + (k - (n - 1) / 2) * 0.25; fireEnemy(e.x, e.z, Math.sin(a), Math.cos(a), 6.5, e.def.dmg); } sfx('spit'); }
    } else if (e.type === 'eraser') eraseTrail(e);
    if (e.def.skill && e.stun <= 0) sp = enemySkill(e, dt, d, dx, dz, sp);
    // movement styles: slither = S-curve, fly = weave (+ bats swoop in and back off), hop = jump, rest
    const mv = e.def.move;
    let mx = dx, mz = dz, wob = 0, hy = 0;
    if (mv === 'slither') wob = Math.sin(t * 5 + e.phase) * 0.75;
    else if (mv === 'fly') wob = Math.sin(t * 2.2 + e.phase) * 0.5;
    else if (mv === 'hop' && e.stun <= 0) { e.hop = (e.hop + dt * 1.4) % 1; if (e.hop < 0.6) { sp *= 1.8; hy = Math.sin(e.hop / 0.6 * Math.PI) * 0.8; } else sp = 0; }
    if (e.def.swoop) { e.swoopT -= dt; if (d < 1.4 && e.swoopT <= 0) e.swoopT = 0.9; if (e.swoopT > 0) { sp = -sp * 0.7; wob = 0.9; } }
    if (wob) { const c = Math.cos(wob), sn = Math.sin(wob); mx = dx * c + dz * sn; mz = -dx * sn + dz * c; }
    if (e.charge > 0 && (e.type === 'dasher' || e.def.charger) && e.cdx === 0 && e.cdz === 0) { e.cdx = dx; e.cdz = dz; }
    if (e.charge > 0) { e.x += e.cdx * dt * 17; e.z += e.cdz * dt * 17; }
    else { e.x += mx * sp * dt; e.z += mz * sp * dt; }
    e.x += e.kx * dt; e.z += e.kz * dt;
    e.kx *= Math.pow(0.0005, dt); e.kz *= Math.pow(0.0005, dt);
    // separation (cheap, only from later enemies)
    for (let j = i + 1; j < enemies.length; j++) {
      const o = enemies[j];
      if (!o.alive || mv === 'fly' || o.def.move === 'fly') continue; // flyers pass over everything
      const sx = e.x - o.x, sz = e.z - o.z, rr = e.def.r + o.def.r;
      const dd = sx * sx + sz * sz;
      if (dd < rr * rr && dd > 0.0001) {
        const l = Math.sqrt(dd), push = (rr - l) * 0.5 / l;
        const we = e.boss ? 0.05 : 1, wo = o.boss ? 0.05 : 1;
        e.x += sx * push * we; e.z += sz * push * we; o.x -= sx * push * wo; o.z -= sz * push * wo;
      }
    }
    const el = Math.hypot(e.x, e.z);
    if (el > R) { e.x *= R / el; e.z *= R / el; }
    // contact damage
    if (!player.dead && d < e.def.r * e.size + 0.45) hurtPlayer(e.def.dmg * (1 + 0.25 * e.tier));
    // visuals
    e.root.position.set(e.x, 0, e.z);
    // smooth turn + lean into the turn
    const want = e.charge > 0 ? Math.atan2(e.cdx, e.cdz) : sp < 0 ? Math.atan2(-mx, -mz) : Math.atan2(mx, mz);
    let dy = want - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    e.yaw += dy * Math.min(1, dt * (e.charge > 0 ? 20 : 7));
    e.root.rotation.y = e.yaw;
    e.body.rotation.z = Math.max(-0.35, Math.min(0.35, -dy * 0.5));
    if (mv === 'fly') hy = e.def.fly + Math.sin(t * 3 + e.phase) * 0.25;
    if (!(e.lunge > 0)) e.body.position.y = hy;
    e.shadow.scale.setScalar(e.def.r * 2.6 * Math.max(0.5, 1 - hy * 0.25));
    const fq = mv === 'crawl' ? 26 : e.type === 'runner' || mv === 'run' ? 22 : 12;
    const sq = Math.sin(t * fq + e.phase), amp = mv === 'crawl' ? 0.6 : mv === 'hop' ? 0 : 1;
    if (mv === 'fly' && e.def.swoop) e.body.scale.set(1 + Math.sin(t * 30 + e.phase) * 0.35, 1, 1); // wing flap
    else e.body.scale.set(1 - sq * 0.06 * amp, 1 + sq * 0.1 * amp, 1 - sq * 0.06 * amp);
    if (mv === 'slither') e.body.rotation.y = Math.sin(t * 5 + e.phase + 1.2) * 0.45;
    if (mv === 'hop') e.body.rotation.x = e.hop < 0.6 ? -0.25 : 0;
    const pop = e.spawnT < 1 ? 1 + Math.sin(e.spawnT * Math.PI) * 0.3 : 1;
    e.root.scale.setScalar(Math.max(0.01, e.spawnT) * pop * e.size);
    if (e.enraged) e.body.rotation.z = Math.sin(t * 40) * 0.08;
    if (e.mixer) e.mixer.update(dt * (e.stun > 0 ? 0.2 : 1));
    e.flash -= dt;
    const on = e.flash > 0 || (e.warn > 0 && Math.floor(t * 12) % 2 === 0);
    if (on !== e.flashOn) {
      e.flashOn = on;
      for (const m of e.mats) m.emissive.setRGB(on ? 1 : 0, on ? (e.warn > 0 ? 0.2 : 1) : 0, on ? (e.warn > 0 ? 0.2 : 1) : 0);
    }
  }
  for (let i = dying.length - 1; i >= 0; i--) {
    const e = dying[i]; e.dieT += dt;
    const k = e.dieT / 0.35;
    if (k >= 1) { e.root.visible = false; e.root.position.y = 0; e.root.rotation.x = 0; enemyPool[e.type].push(e); dying.splice(i, 1); continue; }
    e.dvy -= 30 * dt;
    e.root.position.x += e.dvx * dt; e.root.position.z += e.dvz * dt; e.root.position.y = Math.max(0, e.root.position.y + e.dvy * dt);
    e.root.rotation.x += dt * 14;
    e.root.scale.setScalar(k < 0.2 ? 1 + k * 2 : 1.4 * (1 - (k - 0.2) / 0.8));
    if (!e.flashOn) { e.flashOn = true; for (const m of e.mats) m.emissive.setRGB(1, 1, 1); }
  }
  // compact enemy list
  for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].alive) enemies.splice(i, 1);

  // ---- gems ----
  for (let i = gems.length - 1; i >= 0; i--) {
    const g = gems[i];
    if (g.vy !== 0 || g.y > 0.5) { g.vy -= 18 * dt; g.y += g.vy * dt; if (g.y <= 0.5) { g.y = 0.5; g.vy = 0; } }
    const dx = player.x - g.x, dz = player.z - g.z, d = Math.hypot(dx, dz);
    if (!g.pull && d < (g.kind === 'key' ? 1.6 : player.magnet) && !player.dead) g.pull = true;
    if (g.pull) {
      g.v = Math.min(g.v + dt * 40, 26);
      g.x += (dx / d) * g.v * dt; g.z += (dz / d) * g.v * dt;
      if (d < 0.5) {
        g.m.visible = false; gemPool[g.kind].push(g); gems.splice(i, 1);
        if (g.kind === 'heart') { healPlayer(25); sfx('heal'); }
        else if (g.kind === 'key') openGate();
        else if (g.kind === 'coin') { addGold(Math.round(g.value * (1 + 0.2 * (save.upg.gold || 0)) * 10) / 10); sfx('gem', 8); }
        else if (POWER[g.kind]) usePower(g.kind);
        else { comboT = 0.6; combo++; sfx('gem', combo); gainXp(g.value); }
        continue;
      }
    }
    g.m.position.set(g.x, g.y + Math.sin(t * 4 + i) * 0.08, g.z);
    g.m.rotation.y += dt * (POWER[g.kind] ? 6 : 3);
  }
  comboT -= dt; if (comboT <= 0) combo = 0;

  // ---- hud ----
  $('timer').textContent = fmt(t);
  updateWorld(dt);
  if (!player.dead) director(dt);
}
let combo = 0, comboT = 0;

// monster skills
function skillPop(e, icon) { if ((e.x - player.x) ** 2 + (e.z - player.z) ** 2 < 140) popNum(e.x, e.z, icon, 'skill'); }
function enemySkill(e, dt, d, dx, dz, sp) {
  if (e.skT === undefined) e.skT = 0.8 + Math.random() * 2;
  e.skT -= dt;
  const k = e.def.skill;
  if (k === 'web') {
    if (e.skT <= 0 && d < 8 && d > 2) { e.skT = 5 + Math.random() * 3; const b = fireEnemy(e.x, e.z, dx, dz, 7, 0); b.web = true; b.m.material = webMat; sfx('spit'); skillPop(e, '🕸️'); }
  } else if (k === 'blink') {
    if (e.skT <= 0 && d > 5) {
      e.skT = 4 + Math.random() * 3;
      burst(e.x, 1, e.z, e.def.glow, 10, 4, 0.2, 0.4);
      const a = Math.random() * 6.28; e.x = player.x + Math.cos(a) * 3.2; e.z = player.z + Math.sin(a) * 3.2;
      addRing(e.x, e.z, e.def.glow, 2.5, 0.4); burst(e.x, 1, e.z, e.def.glow, 10, 4, 0.2, 0.4); e.spawnT = 0.3; sfx('zap'); skillPop(e, '👻');
    }
  } else if (k === 'lunge') { // wolves/snakes/frogs leap at you
    if (e.lungeW > 0) { e.lungeW -= dt; e.warn = e.lungeW; e.body.scale.y = 0.75; if (e.lungeW <= 0) { e.lunge = 0.32; e.cdx = dx; e.cdz = dz; burst(e.x, 0.2, e.z, 0xb9ab9c, 5, 3, 0.18, 0.3); } return 0; }
    if (e.lunge > 0) { e.lunge -= dt; e.x += e.cdx * dt * 15; e.z += e.cdz * dt * 15; e.body.position.y = Math.sin((1 - e.lunge / 0.32) * Math.PI) * 0.6; return 0; }
    if (e.skT <= 0 && d < 6 && d > 1.2) { e.skT = 2.5 + Math.random() * 2; e.lungeW = 0.35; skillPop(e, '💢'); }
  } else if (k === 'bone') {
    if (e.skT <= 0 && d < 9) { e.skT = 3.5 + Math.random() * 2; fireEnemy(e.x, e.z, dx, dz, 8, e.def.dmg); sfx('throw'); skillPop(e, '💀'); }
  } else if (k === 'burrow') { // rats dig under and pop up next to you
    if (e.skT <= 0 && d > 6) {
      e.skT = 6 + Math.random() * 3; burst(e.x, 0.2, e.z, 0x8a6a4a, 12, 4, 0.22, 0.5);
      const a = Math.random() * 6.28; e.x = player.x + Math.cos(a) * 2.8; e.z = player.z + Math.sin(a) * 2.8;
      burst(e.x, 0.2, e.z, 0x8a6a4a, 12, 4, 0.22, 0.5); e.spawnT = 0.2; sfx('cut'); skillPop(e, '🕳️');
    }
  } else if (k === 'spikes') { // stegosaur: ring of spikes
    if (e.skT <= 0) { e.skT = 3.5; const n = 14, o = Math.random(); for (let i = 0; i < n; i++) { const a = (i + o) / n * 6.28; fireEnemy(e.x, e.z, Math.cos(a), Math.sin(a), 7, 12); } sfx('nova'); addRing(e.x, e.z, 0xffb000, 4, 0.4); skillPop(e, '🔺'); }
  } else if (k === 'slam') {
    if (e.slam > 0) {
      e.slam -= dt; e.warn = e.slam;
      if (e.slam <= 0) {
        addRing(e.x, e.z, 0xffb000, 3.4, 0.4); burst(e.x, 0.3, e.z, 0xb9ab9c, 18, 6, 0.3, 0.5); sfx('boom'); shake = Math.max(shake, 0.35);
        if (d < 3.4) hurtPlayer(e.def.dmg * 1.4);
      }
      return 0;
    }
    if (e.skT <= 0 && d < 3.5) { e.skT = 3.5; e.slam = 0.7; addRing(e.x, e.z, 0xff4060, 3.4, 0.7, false, 0.5); skillPop(e, '💥'); }
  }
  return sp;
}
// directional particle jet (fire breath)
function spray(x, y, z, dx, dz, color, n, speed, spread) {
  _c.set(color);
  for (let i = 0; i < n; i++) {
    const p = parts[pIdx]; pMesh.setColorAt(pIdx, _c); pIdx = (pIdx + 1) % PN;
    const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * spread * 2, sp = speed * (0.6 + Math.random() * 0.5);
    Object.assign(p, { x, y, z, vx: Math.sin(a) * sp, vy: 3 + Math.random() * 3, vz: Math.cos(a) * sp, s: 0.35 + Math.random() * 0.35, life: 0.55 });
    p.max = p.life;
  }
  pMesh.instanceColor.needsUpdate = true;
}

function dasherAI(e, dt, d) {
  if (e.warn > 0) { e.warn -= dt; if (e.warn <= 0) { e.charge = e.def.charger ? 0.75 : 0.38; e.cdx = e.cdz = 0; } return 0; }
  if (e.charge > 0) { e.charge -= dt; return 0; }
  e.atk -= dt;
  if (e.atk <= 0 && d < (e.def.charger ? 12 : 8)) { e.warn = e.def.charger ? 0.8 : 0.6; e.atk = 2.6 + Math.random(); skillPop(e, '⚡'); }
  return e.speed;
}
function eraseTrail(e) {
  for (let i = trail.length - 1; i >= 0; i--) {
    const p = trail[i];
    if ((p.x - e.x) ** 2 + (p.z - e.z) ** 2 < 0.45) {
      trail.splice(0, i + 1);
      burst(p.x, 0.2, p.z, 0xffffff, 8, 4, 0.15, 0.3); sfx('cut');
      return;
    }
  }
}

// ================= extra weapons: boomerang, missiles, hot trail, mines =================
const projs = [];
const boomGeo = new THREE.TorusGeometry(0.32, 0.1, 6, 16), boomMat = new THREE.MeshBasicMaterial({ color: THEME.fx.boom });
const missGeo = new THREE.ConeGeometry(0.12, 0.45, 6).rotateX(Math.PI / 2), missMat = new THREE.MeshBasicMaterial({ color: THEME.fx.missile });
const mineGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.16, 10), mineMat = new THREE.MeshBasicMaterial({ color: THEME.fx.mine });
function addProj(kind, geo, mat, glowColor, glowSize, props) {
  const m = new THREE.Mesh(geo, mat);
  m.add(glowSprite(glowColor, glowSize));
  scene.add(m);
  const o = { kind, m, life: 99, hits: new Map(), ...props };
  projs.push(o); return o;
}
function explode(x, z, rad, dmg, color) {
  addRing(x, z, color, rad, 0.3);
  burst(x, 0.5, z, color, 14, 7, 0.25, 0.4);
  sfx('boom'); shake = Math.max(shake, 0.18);
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz);
    if (d < rad + e.def.r) damageEnemy(e, dmg, dx / (d || 1), dz / (d || 1), 7);
  }
}
function updateWeapons2(dt) {
  if (player.dead) return;
  // boomerang discs
  if (W.boomLv > 0 && (W.boomT -= dt) <= 0) {
    const tg = nearestEnemy(player.x, player.z, 11);
    if (tg) {
      W.boomT = 2.1 - W.boomLv * 0.15;
      const base = Math.atan2(tg.x - player.x, tg.z - player.z);
      for (let k = 0; k < W.boomLv; k++) {
        const a = base + (k - (W.boomLv - 1) / 2) * 0.5;
        addProj('boom', boomGeo, boomMat, THEME.fx.boom, 1.3, { x: player.x, z: player.z, dx: Math.sin(a), dz: Math.cos(a), out: 0, back: false });
      }
      sfx('throw');
    }
  }
  // homing missiles
  if (W.missLv > 0 && (W.missT -= dt) <= 0) {
    W.missT = 2.6 - W.missLv * 0.2;
    for (let k = 0; k < Math.min(W.missLv, 4); k++) {
      const a = Math.random() * 6.28;
      addProj('miss', missGeo, missMat, THEME.fx.missile, 0.9, { x: player.x, z: player.z, vx: Math.cos(a) * 6, vz: Math.sin(a) * 6, life: 3, target: null });
    }
    sfx('throw');
  }
  // mines
  if (W.mineLv > 0 && (W.mineT -= dt) <= 0) {
    W.mineT = 1.5 - W.mineLv * 0.15;
    if (projs.filter((o) => o.kind === 'mine').length < 8 + W.mineLv * 2)
      addProj('mine', mineGeo, mineMat, THEME.fx.mine, 1.0, { x: player.x, z: player.z, arm: 0.4, life: 20 });
  }
  // hot trail
  if (W.fireLv > 0 && (W.fireT -= dt) <= 0) {
    W.fireT = 0.25;
    for (const e of enemies) {
      if (!e.alive) continue;
      const rr = (e.def.r + 0.35) ** 2;
      for (let i = 0; i < trail.length; i += 2) {
        const p = trail[i];
        if ((p.x - e.x) ** 2 + (p.z - e.z) ** 2 < rr) { damageEnemy(e, 3 + W.fireLv * 3, 0, 0, 0); if (Math.random() < 0.3) burst(e.x, 0.4, e.z, THEME.fx.fire, 2, 2, 0.15, 0.3); break; }
      }
    }
  }
  for (let i = projs.length - 1; i >= 0; i--) {
    const o = projs[i];
    o.life -= dt;
    let dead = o.life <= 0;
    if (o.kind === 'boom') {
      const sp = 13;
      if (!o.back) { o.x += o.dx * sp * dt; o.z += o.dz * sp * dt; o.out += sp * dt; if (o.out > 7) o.back = true; }
      else {
        const dx = player.x - o.x, dz = player.z - o.z, d = Math.hypot(dx, dz) || 1;
        o.x += (dx / d) * sp * 1.2 * dt; o.z += (dz / d) * sp * 1.2 * dt;
        if (d < 0.7) dead = true;
      }
      o.m.position.set(o.x, 0.8, o.z); o.m.rotation.set(Math.PI / 2, 0, t * 20);
      for (const e of enemies) {
        if (!e.alive || (o.hits.get(e) || 0) > t) continue;
        if ((e.x - o.x) ** 2 + (e.z - o.z) ** 2 < (e.def.r + 0.4) ** 2) { o.hits.set(e, t + 0.35); damageEnemy(e, 12 + W.boomLv * 5, o.dx, o.dz, 3); }
      }
    } else if (o.kind === 'miss') {
      if (!o.target || !o.target.alive) o.target = nearestEnemy(o.x, o.z, 14);
      if (o.target) {
        const dx = o.target.x - o.x, dz = o.target.z - o.z, d = Math.hypot(dx, dz) || 1;
        o.vx += (dx / d) * 40 * dt; o.vz += (dz / d) * 40 * dt;
        const v = Math.hypot(o.vx, o.vz), max = 13;
        if (v > max) { o.vx *= max / v; o.vz *= max / v; }
        if (d < o.target.def.r + 0.3) { explode(o.x, o.z, 1.8, 18 + W.missLv * 6, THEME.fx.missile); dead = true; }
      }
      o.x += o.vx * dt; o.z += o.vz * dt;
      o.m.position.set(o.x, 1, o.z); o.m.rotation.y = Math.atan2(o.vx, o.vz);
      if (Math.random() < 0.5) burst(o.x, 1, o.z, 0xffffff, 1, 0.5, 0.12, 0.25);
    } else if (o.kind === 'mine') {
      o.arm -= dt;
      o.m.position.set(o.x, 0.1, o.z);
      o.m.children[0].visible = Math.floor(t * (o.arm > 0 ? 4 : 8)) % 2 === 0;
      if (o.arm <= 0) for (const e of enemies) {
        if (e.alive && (e.x - o.x) ** 2 + (e.z - o.z) ** 2 < (e.def.r + 0.6) ** 2) { explode(o.x, o.z, 2 + W.mineLv * 0.3, 28 + W.mineLv * 12, THEME.fx.mine); dead = true; break; }
      }
    }
    if (dead) { scene.remove(o.m); projs.splice(i, 1); }
  }
}

function bossAI(e, dt, dx, dz, d) {
  if (e.warn > 0) {
    e.warn -= dt;
    if (e.warn <= 0 && !e.breathing) { e.charge = 0.65; e.cdx = dx; e.cdz = dz; shake = Math.max(shake, 0.3); sfx('boss'); }
    return 0;
  }
  if (e.breathing) { // fire cone
    e.breath -= dt;
    const fx = e.x + e.cdx * 2.2, fz = e.z + e.cdz * 2.2;
    spray(fx, 2.2, fz, e.cdx, e.cdz, Math.random() < 0.5 ? 0xff7a2f : 0xffd166, 6, 13, 0.35);
    if (Math.random() < 0.3) sfx('boom');
    const px = player.x - e.x, pz = player.z - e.z, pd = Math.hypot(px, pz);
    if (pd < 9 && (px * e.cdx + pz * e.cdz) / (pd || 1) > Math.cos(0.4)) hurtPlayer(14);
    shake = Math.max(shake, 0.15);
    if (e.breath <= 0) e.breathing = false;
    return 0;
  }
  if (e.stun > 0) { e.stun -= dt; e.body.rotation.y += dt * 8; return 0; }
  e.body.rotation.y = 0;
  if (e.charge > 0) { e.charge -= dt; burst(e.x, 0.3, e.z, 0x888888, 1, 2, 0.4, 0.4); return 0; }
  e.atk -= dt;
  if (e.atk <= 0) {
    if (Math.random() < 0.35 && d < 10) { // FIRE BREATH: telegraph, then a cone of fire toward where you were
      e.breath = 1.4; e.cdx = dx; e.cdz = dz; e.atk = 3.4; e.warn = 0.6; e.breathing = true; sfx('warn');
      banner('🔥 FIRE BREATH!', '#ff7a2f');
    } else if (Math.random() < 0.4 && d > 5) {
      e.warn = 0.85; e.atk = 3.2; sfx('warn');
      addRing(e.x, e.z, 0xff4060, 3.5, 0.85, false, 0.6);
    } else {
      e.atk = 2.6;
      const n = 16, off = Math.random();
      for (let k = 0; k < n; k++) { const a = (k + off) / n * 6.28; fireEnemy(e.x, e.z, Math.cos(a), Math.sin(a), 7.5); }
      sfx('nova');
    }
  }
  return e.speed;
}

function usePower(kind) {
  sfx('level'); shake = Math.max(shake, 0.3);
  addRing(player.x, player.z, POWER[kind], 14, 0.6);
  if (kind === 'vacuum') { for (const g of gems) g.pull = true; banner('🧲 VACUUM!', '#b36bff'); }
  else if (kind === 'freeze') { for (const e of enemies) if (e.alive) { e.stun = 3; burst(e.x, 0.8, e.z, POWER.freeze, 2, 2, 0.2, 0.5); } banner('❄️ FREEZE!', '#7fe3ff'); }
  else { W.frenzy = 6; banner('🔥 FRENZY!', '#ff7a2f'); }
}

function hurtPlayer(dmg) {
  if (player.inv > 0 || player.dead) return;
  player.hp -= dmg; player.inv = 1.0;
  shake = Math.max(shake, 0.35); sfx('hurt');
  burst(player.x, 1, player.z, 0xff4060, 10, 5);
  $('vignette').style.opacity = 1; setTimeout(updateHud, 160);
  // shove nearby enemies away so the player can escape
  for (const e of enemies) {
    if (!e.alive || e.boss) continue;
    const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
    if (d < 3) { e.kx += (dx / (d || 1)) * 10; e.kz += (dz / (d || 1)) * 10; }
  }
  if (player.hp <= 0) {
    player.dead = true; player.hp = 0; timeScale = 0.3;
    if (hero.play) hero.play(hero.cfg.death, 0.1, true);
    burst(player.x, 1, player.z, 0x4ee6ff, 50, 9, 0.35, 1);
    hero.root.visible = true;
    setTimeout(() => { timeScale = 1; gameOver(false); }, 1400);
  }
  updateHud();
}

// ================= render loop =================
let lastT = performance.now();
const camPos = new THREE.Vector3();
let fpsAcc = 0, fpsN = 0;
window.__fps = 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - lastT) / 1000, 1 / 20);
  lastT = now;
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { window.__fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }

  if (state === 'play') {
    if (hitstop > 0) hitstop -= dt;
    else update(dt * timeScale);
    if (player.dead && !hero.play) { hero.root.rotation.z = Math.min(hero.root.rotation.z + dt * 3, Math.PI / 2); }
  } else if (state === 'menu') {
    hero.root.rotation.y += dt * 0.8;
    hero.body.position.y = Math.sin(now / 300) * 0.08;
  }
  const fdt = state === 'play' ? dt * timeScale : state === 'menu' ? dt : 0;
  if (hero.mixer) hero.mixer.update(state === 'over' ? dt : fdt);
  updateParts(fdt);
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += fdt;
    const f = r.t / r.dur;
    if (f >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); continue; }
    if (r.follow) r.m.position.set(player.x, 0.1, player.z);
    r.m.scale.setScalar(0.3 + f * r.maxR); r.m.material.opacity = r.opacity * (1 - f);
  }
  for (let i = fills.length - 1; i >= 0; i--) {
    const f = fills[i]; f.t += fdt;
    const k = 1 - f.t / 1.4;
    if (k <= 0) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); fills.splice(i, 1); continue; }
    f.m.material.opacity = f.t < 0.15 ? 0.75 : 0.35 * k;
  }
  drawTrail();
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]; l.t -= fdt; l.l.material.opacity = Math.max(0, l.t / 0.18);
    if (l.t <= 0) { scene.remove(l.l); l.l.geometry.dispose(); l.l.material.dispose(); lines.splice(i, 1); }
  }
  updateNums(state === 'levelup' ? 0 : dt);

  // camera follow + shake
  const menu = state === 'menu';
  if (bossIntro > 0 && state === 'play') { bossIntro -= dt; if (bossIntro <= 0) timeScale = 1; }
  const foc = bossIntro > 0 && boss ? boss : player, fx = player.x + (foc.x - player.x) * 0.85, fz = player.z + (foc.z - player.z) * 0.85;
  camPos.set(fx, 0, fz).add(menu ? _v.set(0, 7, 9) : bossIntro > 0 ? _v.copy(CAM_OFF).multiplyScalar(1.25) : CAM_OFF);
  camera.position.lerp(camPos, menu ? 1 : 1 - Math.pow(0.0001, dt));
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.8);
    const s = shake * shake * 1.2;
    camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; camera.position.z += (Math.random() - 0.5) * s;
  }
  const fovT = dash.t > 0 ? 56 : 48; if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
  camera.lookAt(fx, menu ? 4.2 : 0, fz - (menu ? 0 : 1.5));
  renderer.render(scene, camera);
}

// test hooks (used by automated checks only)
window.__game = {
  get state() { return state; }, get t() { return t; }, get enemies() { return enemies.length; }, get player() { return player; },
  get level() { return player.level; }, get list() { return enemies; }, get kills() { return kills; }, get gems() { return gems; }, get loops() { return loops; }, get bestLoop() { return bestLoop; }, get tier() { return evoTier; }, get form() { return heroForm; }, get relics() { return relics.size; }, gain: (v) => gainXp(v),
  setHold(h) { input.hold = h; }, setAim(a) { aim = a; }, get aim() { return aim; }, skipTo(s) { t = s; }, god() { player.maxHp = player.hp = 1e6; }, start: startGame, die: () => { player.inv = 0; hurtPlayer(1e9); }, ticket: () => { bounty = bountyGoal - 1; addBounty(); }, get gold() { return runGold; }, get scratch() { return sc; }, warp: (n) => setArea(n), get area() { return area; }, get gateOpen() { return gate.open; }, killBoss: () => boss && boss.alive && damageEnemy(boss, 1e7), toGate: () => { const g = world.gates[gate.i]; player.x = g.x * 0.96; player.z = g.z * 0.96; }, zoom: (k) => CAM_OFF.set(0, 19, 11).multiplyScalar(k), power: (k) => usePower(k), spawn: (type, x, z) => spawnEnemy(type, x, z), upgrade: (id) => { const u = UPG.find((v) => v.id === id); upLv[id] = (upLv[id] || 0) + 1; u.apply(); },
};

updateHud();
requestAnimationFrame(frame);
