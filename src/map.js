// Haunted graveyard arena built from KayKit Halloween Bits (CC0). All props share one texture,
// so every placed prop is merged into ONE static mesh (1 draw call) + glow sprites for lights.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = 'models/halloween/';
const NAMES = ['fence', 'fence_pillar', 'arch_gate', 'crypt', 'grave_A', 'grave_B', 'grave_A_destroyed', 'gravestone', 'gravemarker_A', 'gravemarker_B',
  'pumpkin_orange', 'pumpkin_orange_jackolantern', 'pumpkin_yellow', 'pumpkin_orange_small', 'lantern_standing', 'post_lantern', 'candle_triple', 'skull_candle',
  'skull', 'bone_A', 'bone_B', 'floor_dirt_grave', 'bench', 'shrine_candles', 'coffin', 'tree_dead_small', 'tree_dead_medium', 'tree_dead_large',
  'tree_pine_orange_large', 'tree_pine_orange_medium', 'tree_pine_yellow_large', 'tree_pine_yellow_medium', 'tree_pine_orange_small'];

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

function tileTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), n = 4, s = 512 / n, r = rng(7);
  g.fillStyle = '#8d8177'; g.fillRect(0, 0, 512, 512); // grout
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const l = 68 + r() * 6;
    g.fillStyle = `hsl(28, 12%, ${l}%)`;
    g.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x * s + 3, y * s + 3, s - 6, 4);
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(110,95,85,0.35)'; g.fillRect(x * s + 10 + r() * (s - 24), y * s + 10 + r() * (s - 24), 5, 5); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function cobbleTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d'), r = rng(3);
  g.fillStyle = '#6f6a72'; g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 70; i++) {
    const x = r() * 512, y = r() * 128, w = 16 + r() * 18, h = 12 + r() * 12;
    g.fillStyle = `hsl(250, 6%, ${50 + r() * 14}%)`;
    g.beginPath(); g.ellipse(x, y, w / 2, h / 2, r() * 3, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

export async function buildMap(scene, R, glowSprite) {
  // ---- ground: dark grass outside, stone tiles inside, cobble ring path ----
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x4b4a3a }));
  outside.rotation.x = -Math.PI / 2; outside.position.y = -0.02; scene.add(outside);
  const tex = tileTexture(); tex.repeat.set(R * 2 / 8, R * 2 / 8);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 1.2, 96), new THREE.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const ctex = cobbleTexture(); ctex.repeat.set(14, 1);
  const pathR = R * 0.55;
  const path = new THREE.Mesh(new THREE.RingGeometry(pathR - 1.1, pathR + 1.1, 96, 1), new THREE.MeshLambertMaterial({ map: ctex, transparent: true, opacity: 0.85 }));
  { // map ring uv: u = angle, v = radius
    const pos = path.geometry.attributes.position, uv = path.geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); uv.setXY(i, (Math.atan2(y, x) / (Math.PI * 2) + 0.5), (Math.hypot(x, y) - pathR + 1.1) / 2.2); }
  }
  path.rotation.x = -Math.PI / 2; path.position.y = 0.01; scene.add(path);

  // ---- props ----
  const loader = new GLTFLoader();
  const src = {};
  await Promise.all(NAMES.map((n) => loader.loadAsync(BASE + n + '.gltf').then((g) => (src[n] = g.scene)).catch(() => {})));
  let map = null;
  const geos = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), S = 0.85;
  const place = (name, x, z, rotY = 0, scale = 1) => {
    const root = src[name]; if (!root) return;
    m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(1, 1, 1).multiplyScalar(S * scale));
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh) return;
      map ||= o.material.map;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m4, o.matrixWorld));
      geos.push(g);
    });
  };
  const glows = [];
  const light = (x, y, z, color = 0xffa040, size = 2.2) => { const s = glowSprite(color, size); s.position.set(x, y, z); scene.add(s); glows.push(s); };
  const r = rng(42);

  // fence border with pillars, four arch gates
  const fw = src.fence ? new THREE.Box3().setFromObject(src.fence).getSize(new THREE.Vector3()).x * S : 2;
  const fr = R + 0.7, nF = Math.floor((Math.PI * 2 * fr) / fw);
  for (let i = 0; i < nF; i++) {
    const a = (i / nF) * Math.PI * 2, x = Math.cos(a) * fr, z = Math.sin(a) * fr;
    if (i % Math.floor(nF / 4) === 0) { place('arch_gate', x, z, -a + Math.PI / 2, 1); continue; }
    place('fence', x, z, -a + Math.PI / 2);
    if (i % 3 === 0) place('fence_pillar', Math.cos(a - Math.PI / nF) * fr, Math.sin(a - Math.PI / nF) * fr, -a);
  }
  // outside: autumn forest, crypts, dead trees
  const trees = ['tree_pine_orange_large', 'tree_pine_yellow_large', 'tree_pine_orange_medium', 'tree_pine_yellow_medium', 'tree_dead_large'];
  for (let i = 0; i < 110; i++) {
    const a = r() * Math.PI * 2, d = R + 3 + r() * 16;
    place(trees[Math.floor(r() * trees.length)], Math.cos(a) * d, Math.sin(a) * d, r() * 6.28, 0.9 + r() * 0.7);
  }
  for (const a of [0.6, 2.3, 4.1, 5.4]) place('crypt', Math.cos(a) * (R + 6), Math.sin(a) * (R + 6), -a - Math.PI / 2, 1.3);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.1; const x = Math.cos(a) * (R + 2), z = Math.sin(a) * (R + 2); place('post_lantern', x, z, -a); light(x, 2.4 * S, z, 0xffb050, 2.6); }
  // inside: graves in little rows, pumpkins, lanterns, candles, bones (no collision, kept off the center)
  const graves = ['grave_A', 'grave_B', 'gravestone', 'gravemarker_A', 'gravemarker_B', 'grave_A_destroyed'];
  for (let c = 0; c < 9; c++) { // grave clusters
    const a = (c / 9) * Math.PI * 2 + r() * 0.4, d = 9 + r() * (R - 13);
    if (Math.abs(d - pathR) < 2) continue;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    place('floor_dirt_grave', cx, cz, a, 1.2);
    for (let k = 0; k < 4; k++) place(graves[Math.floor(r() * graves.length)], cx + (k % 2 - 0.5) * 2.2, cz + (Math.floor(k / 2) - 0.5) * 2.2, r() * 0.4 - 0.2 + Math.PI, 1);
    place('candle_triple', cx + 1.6, cz - 1.6, 0); light(cx + 1.6, 0.8, cz - 1.6, 0xffd080, 1.2);
  }
  const deco = ['pumpkin_orange', 'pumpkin_orange_jackolantern', 'pumpkin_yellow', 'pumpkin_orange_small', 'skull', 'bone_A', 'bone_B', 'skull_candle'];
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = 6 + r() * (R - 8);
    const n = deco[Math.floor(r() * deco.length)], x = Math.cos(a) * d, z = Math.sin(a) * d;
    place(n, x, z, r() * 6.28, 1);
    if (n === 'pumpkin_orange_jackolantern' || n === 'skull_candle') light(x, 0.6, z, 0xff8a30, 1.4);
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; const x = Math.cos(a) * (pathR + 1.6), z = Math.sin(a) * (pathR + 1.6); place('lantern_standing', x, z, -a); light(x, 1.3, z, 0xffb050, 2); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; place('bench', Math.cos(a) * (pathR - 1.8), Math.sin(a) * (pathR - 1.8), -a + Math.PI / 2); }
  for (let i = 0; i < 6; i++) { const a = r() * Math.PI * 2, d = 10 + r() * (R - 14); place('tree_dead_medium', Math.cos(a) * d, Math.sin(a) * d, r() * 6.28, 0.9); }
  place('shrine_candles', 0, -R * 0.82, 0, 1.2); light(0, 1, -R * 0.82, 0xffd080, 2.5);

  if (geos.length) {
    const merged = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ map }));
    scene.add(merged);
  }
  return { glows };
}
