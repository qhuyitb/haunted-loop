// Three arenas built from KayKit Halloween Bits (CC0). All props share one texture,
// so each area's props are merged into ONE static mesh (1 draw call) + glow sprites for lights.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = 'models/halloween/';
const NAMES = ['fence', 'fence_pillar', 'fence_broken', 'fence_pillar_broken', 'arch_gate', 'crypt', 'grave_A', 'grave_B', 'grave_A_destroyed', 'gravestone', 'gravemarker_A', 'gravemarker_B',
  'pumpkin_orange', 'pumpkin_orange_jackolantern', 'pumpkin_yellow', 'pumpkin_yellow_jackolantern', 'pumpkin_orange_small', 'pumpkin_yellow_small', 'lantern_standing', 'post_lantern', 'post_skull', 'candle_triple', 'candle_melted', 'skull_candle',
  'skull', 'bone_A', 'bone_B', 'bone_C', 'ribcage', 'floor_dirt_grave', 'floor_dirt', 'bench', 'shrine_candles', 'shrine', 'coffin', 'coffin_decorated', 'pillar', 'plaque_candles', 'tree_dead_small', 'tree_dead_medium', 'tree_dead_large', 'tree_dead_large_decorated',
  'tree_pine_orange_large', 'tree_pine_orange_medium', 'tree_pine_yellow_large', 'tree_pine_yellow_medium', 'tree_pine_orange_small', 'tree_pine_yellow_small'];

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

function grassTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), r = rng(11);
  g.fillStyle = '#6f9840'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `hsla(${85 + r() * 25}, 40%, ${36 + r() * 12}%, 0.35)`;
    g.beginPath(); g.ellipse(r() * 512, r() * 512, 4 + r() * 14, 3 + r() * 8, r() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 60; i++) { g.fillStyle = `hsla(${20 + r() * 25}, 80%, ${50 + r() * 12}%, 0.85)`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 5, 3, r() * 3, 0, Math.PI * 2); g.fill(); } // fallen leaves
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function cryptTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), n = 4, s = 512 / n, r = rng(5);
  g.fillStyle = '#2a1418'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = `hsl(${345 + r() * 15}, 12%, ${34 + r() * 7}%)`;
    g.fillRect(x * s + 4, y * s + 4, s - 8, s - 8);
  }
  g.strokeStyle = '#ff4a2a'; g.lineWidth = 2; g.shadowColor = '#ff6a2a'; g.shadowBlur = 6; // glowing lava cracks
  for (let i = 0; i < 4; i++) { g.beginPath(); let px = r() * 512, py = r() * 512; g.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 90; py += (r() - 0.5) * 90; g.lineTo(px, py); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// Builds every area once (shared gltf load). Each area = one Group: ground + ONE merged prop mesh + glow sprites + ambient particles.
// Returns { areas: [{ group, glows, motes }], gates: [{x, z, a}] }
export async function buildMaps(scene, R, glowSprite) {
  const loader = new GLTFLoader();
  const src = {};
  await Promise.all(NAMES.map((n) => loader.loadAsync(BASE + n + '.gltf').then((g) => (src[n] = g.scene)).catch(() => {})));
  let map = null;
  const S = 0.85, fw = src.fence ? new THREE.Box3().setFromObject(src.fence).getSize(new THREE.Vector3()).x * S : 2;
  const fr = R + 0.7, nF = Math.floor((Math.PI * 2 * fr) / fw), gateEvery = Math.floor(nF / 4);
  const gates = [];
  for (let i = 0; i < nF; i += gateEvery) if (gates.length < 4) { const a = (i / nF) * Math.PI * 2; gates.push({ x: Math.cos(a) * fr, z: Math.sin(a) * fr, a }); }

  function area(seed, groundMat, outsideColor, build) {
    const group = new THREE.Group(), geos = [], glows = [], r = rng(seed);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const place = (name, x, z, rotY = 0, scale = 1) => {
      const root = src[name]; if (!root) return;
      m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, rotY), new THREE.Vector3(1, 1, 1).multiplyScalar(S * scale));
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
    const light = (x, y, z, color = 0xffa040, size = 2.2) => { const s = glowSprite(color, size); s.position.set(x, y, z); group.add(s); glows.push(s); };
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: outsideColor }));
    outside.rotation.x = -Math.PI / 2; outside.position.y = -0.02; outside.receiveShadow = true; group.add(outside);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 1.2, 96), groundMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; group.add(floor);
    // fence border with pillars; arch gates at the 4 gate spots
    for (let i = 0; i < nF; i++) {
      const a = (i / nF) * Math.PI * 2, x = Math.cos(a) * fr, z = Math.sin(a) * fr;
      if (i % gateEvery === 0 && i / gateEvery < 4) { place('arch_gate', x, z, -a + Math.PI / 2, 1); continue; }
      place(build.fence || 'fence', x, z, -a + Math.PI / 2);
      if (i % 3 === 0) place(build.pillar || 'fence_pillar', Math.cos(a - Math.PI / nF) * fr, Math.sin(a - Math.PI / nF) * fr, -a);
    }
    build.fn(place, light, r, group);
    if (geos.length) {
      const merged = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ map }));
      merged.receiveShadow = true; group.add(merged);
    }
    group.visible = false; scene.add(group);
    return { group, glows };
  }
  const ring = (n, d, fn, off = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + off; fn(Math.cos(a) * d, Math.sin(a) * d, a); } };
  const scatter = (r, n, dMin, dMax, fn) => { for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = dMin + r() * (dMax - dMin); fn(Math.cos(a) * d, Math.sin(a) * d, a); } };

  // ---------- 1. Haunted Graveyard: stone tiles, cobble ring, graves, lanterns ----------
  const tex = tileTexture(); tex.repeat.set(R * 2 / 8, R * 2 / 8);
  const graveyard = area(42, new THREE.MeshLambertMaterial({ map: tex }), 0x4b4a3a, { fn: (place, light, r, group) => {
    const ctex = cobbleTexture(); ctex.repeat.set(14, 1);
    const pathR = R * 0.55;
    const path = new THREE.Mesh(new THREE.RingGeometry(pathR - 1.1, pathR + 1.1, 96, 1), new THREE.MeshLambertMaterial({ map: ctex, transparent: true, opacity: 0.85 }));
    const pos = path.geometry.attributes.position, uv = path.geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); uv.setXY(i, (Math.atan2(y, x) / (Math.PI * 2) + 0.5), (Math.hypot(x, y) - pathR + 1.1) / 2.2); }
    path.rotation.x = -Math.PI / 2; path.position.y = 0.01; path.receiveShadow = true; group.add(path);
    const trees = ['tree_pine_orange_large', 'tree_pine_yellow_large', 'tree_pine_orange_medium', 'tree_pine_yellow_medium', 'tree_dead_large'];
    scatter(r, 110, R + 3, R + 19, (x, z) => place(trees[Math.floor(r() * trees.length)], x, z, r() * 6.28, 0.9 + r() * 0.7));
    for (const a of [0.6, 2.3, 4.1, 5.4]) place('crypt', Math.cos(a) * (R + 6), Math.sin(a) * (R + 6), -a - Math.PI / 2, 1.3);
    ring(16, R + 2, (x, z, a) => { place('post_lantern', x, z, -a); light(x, 2.4 * S, z, 0xffb050, 2.6); }, 0.1);
    const graves = ['grave_A', 'grave_B', 'gravestone', 'gravemarker_A', 'gravemarker_B', 'grave_A_destroyed'];
    for (let c = 0; c < 9; c++) {
      const a = (c / 9) * Math.PI * 2 + r() * 0.4, d = 9 + r() * (R - 13);
      if (Math.abs(d - pathR) < 2) continue;
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      place('floor_dirt_grave', cx, cz, a, 1.2);
      for (let k = 0; k < 4; k++) place(graves[Math.floor(r() * graves.length)], cx + (k % 2 - 0.5) * 2.2, cz + (Math.floor(k / 2) - 0.5) * 2.2, r() * 0.4 - 0.2 + Math.PI, 1);
      place('candle_triple', cx + 1.6, cz - 1.6, 0); light(cx + 1.6, 0.8, cz - 1.6, 0xffd080, 1.2);
    }
    const deco = ['pumpkin_orange', 'pumpkin_orange_jackolantern', 'pumpkin_yellow', 'pumpkin_orange_small', 'skull', 'bone_A', 'bone_B', 'skull_candle'];
    scatter(r, 46, 6, R - 2, (x, z) => { const n = deco[Math.floor(r() * deco.length)]; place(n, x, z, r() * 6.28, 1); if (n === 'pumpkin_orange_jackolantern' || n === 'skull_candle') light(x, 0.6, z, 0xff8a30, 1.4); });
    ring(8, pathR + 1.6, (x, z, a) => { place('lantern_standing', x, z, -a); light(x, 1.3, z, 0xffb050, 2); }, 0.2);
    ring(4, pathR - 1.8, (x, z, a) => place('bench', x, z, -a + Math.PI / 2), 0.78);
    scatter(r, 6, 10, R - 4, (x, z) => place('tree_dead_medium', x, z, r() * 6.28, 0.9));
    place('shrine_candles', 0, -R * 0.82, 0, 1.2); light(0, 1, -R * 0.82, 0xffd080, 2.5);
  } });

  // ---------- 2. Pumpkin Woods: grass + leaves, tree groves inside, pumpkin patches, dirt paths ----------
  const gtex = grassTexture(); gtex.repeat.set(R * 2 / 14, R * 2 / 14);
  const woods = area(77, new THREE.MeshLambertMaterial({ map: gtex }), 0x5d6a2c, { fence: 'fence_broken', pillar: 'fence_pillar_broken', fn: (place, light, r) => {
    const trees = ['tree_pine_orange_large', 'tree_pine_yellow_large', 'tree_pine_orange_medium', 'tree_pine_yellow_medium', 'tree_pine_orange_small', 'tree_pine_yellow_small'];
    scatter(r, 140, R + 2.5, R + 20, (x, z) => place(trees[Math.floor(r() * trees.length)], x, z, r() * 6.28, 1 + r() * 0.8));
    for (let c = 0; c < 7; c++) { // groves inside the arena
      const a = (c / 7) * Math.PI * 2 + r() * 0.5, d = 11 + r() * (R - 16), cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      for (let k = 0; k < 4; k++) place(trees[Math.floor(r() * trees.length)], cx + (r() - 0.5) * 4, cz + (r() - 0.5) * 4, r() * 6.28, 0.8 + r() * 0.5);
    }
    const pk = ['pumpkin_orange', 'pumpkin_yellow', 'pumpkin_orange_small', 'pumpkin_yellow_small', 'pumpkin_orange_jackolantern', 'pumpkin_yellow_jackolantern'];
    for (let c = 0; c < 10; c++) { // pumpkin patches on dirt
      const a = r() * Math.PI * 2, d = 7 + r() * (R - 10), cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      place('floor_dirt', cx, cz, r() * 6.28, 1.4);
      for (let k = 0; k < 5; k++) { const n = pk[Math.floor(r() * pk.length)], x = cx + (r() - 0.5) * 3, z = cz + (r() - 0.5) * 3; place(n, x, z, r() * 6.28, 1 + r() * 0.4); if (n.includes('jack')) light(x, 0.6, z, 0xff9a30, 1.6); }
    }
    ring(12, R + 2, (x, z, a) => { place('post_skull', x, z, -a); }, 0.15);
    ring(10, R * 0.45, (x, z, a) => { place('post_lantern', x, z, -a); light(x, 2.4 * S, z, 0xffc060, 2.4); }, 0.3);
    scatter(r, 12, 6, R - 3, (x, z) => place('tree_dead_small', x, z, r() * 6.28, 1));
    place('shrine', 0, R * 0.8, Math.PI, 1.2); light(0, 1.2, R * 0.8, 0xffd080, 2.5);
  } });

  // ---------- 3. Blood Moon Crypt: dark red stone with lava cracks, pillars, coffins, bones ----------
  const ktex = cryptTexture(); ktex.repeat.set(R * 2 / 8, R * 2 / 8);
  const crypt = area(13, new THREE.MeshLambertMaterial({ map: ktex, emissive: 0x3a0806, emissiveMap: ktex, emissiveIntensity: 0.5 }), 0x241216, { fn: (place, light, r) => {
    scatter(r, 90, R + 3, R + 20, (x, z) => place(r() < 0.6 ? 'tree_dead_large' : 'tree_dead_large_decorated', x, z, r() * 6.28, 1 + r() * 0.7));
    for (const a of [0.3, 1.9, 3.4, 5.0]) place('crypt', Math.cos(a) * (R + 6), Math.sin(a) * (R + 6), -a - Math.PI / 2, 1.5);
    ring(12, R * 0.62, (x, z, a) => { place('pillar', x, z, -a, 1.3); light(x, 2.8, z, 0xff4030, 2.2); }, 0.25);
    ring(6, R * 0.36, (x, z, a) => { place(a % 2 ? 'coffin_decorated' : 'coffin', x, z, -a, 1.1); place('candle_melted', x + 1, z, 0); light(x + 1, 0.6, z, 0xff6040, 1.3); }, 0.5);
    const bones = ['ribcage', 'skull', 'bone_A', 'bone_B', 'bone_C', 'skull_candle', 'grave_A_destroyed'];
    scatter(r, 60, 5, R - 2, (x, z) => { const n = bones[Math.floor(r() * bones.length)]; place(n, x, z, r() * 6.28, 1 + r() * 0.3); if (n === 'skull_candle') light(x, 0.6, z, 0xff5030, 1.4); });
    ring(16, R + 2, (x, z, a) => { place('post_skull', x, z, -a); light(x, 2.2 * S, z, 0xff3a30, 2.2); }, 0.1);
    place('shrine_candles', 0, -R * 0.8, 0, 1.4); light(0, 1, -R * 0.8, 0xff8050, 3);
  } });

  return { areas: [graveyard, woods, crypt], gates };
}
