// GLB loading + two render paths:
//  - bakeStatic: skinned model frozen in one pose -> single vertex-colored geometry (cheap, for the swarm)
//  - animated: full skinned clone with an AnimationMixer (hero, elite, boss)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const gltfs = {};
export async function loadOne(url) { if (!gltfs[url]) gltfs[url] = await new GLTFLoader().loadAsync(url); }
export async function loadModels(cfgs, onProgress) {
  const loader = new GLTFLoader();
  const urls = [...new Set(Object.values(cfgs).map((c) => c.url))];
  let done = 0;
  await Promise.all(urls.map((u) => loader.loadAsync(u).then((g) => { gltfs[u] = g; onProgress?.(++done / urls.length); })));
}
const tail = (a) => a.name.toLowerCase().split('|').pop();
export const findClip = (anims, name) => {
  if (!name) return null;
  const n = name.toLowerCase();
  return anims.find((a) => tail(a) === n) || anims.find((a) => tail(a).endsWith('_' + n)) || anims.find((a) => tail(a).includes(n));
};

export function bakeStatic(cfg) {
  const g = gltfs[cfg.url];
  const root = SkeletonUtils.clone(g.scene);
  const clip = findClip(g.animations, cfg.pose || 'walk');
  if (clip) { const mx = new THREE.AnimationMixer(root); mx.clipAction(clip).play(); mx.update(clip.duration * 0.3); }
  root.updateMatrixWorld(true);
  const geos = [], v = new THREE.Vector3(), k = cfg.bright || 0; // bright = lift toward white (0..1)
  let map = null;
  root.traverse((o) => {
    if (!o.isMesh || (cfg.hide && cfg.hide.some((h) => o.name.includes(h)))) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    const src = o.geometry, n = src.attributes.position.count;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const c = mat.color, tex = mat.map;
    if (tex) map = tex;
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, v);
      if (!Number.isFinite(v.x + v.y + v.z)) v.fromBufferAttribute(src.attributes.position, i); // unweighted vertex
      v.applyMatrix4(o.matrixWorld);
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      col[i * 3] = c.r + (1 - c.r) * k; col[i * 3 + 1] = c.g + (1 - c.g) * k; col[i * 3 + 2] = c.b + (1 - c.b) * k;
      if (tex && src.attributes.uv) { uv[i * 2] = src.attributes.uv.getX(i); uv[i * 2 + 1] = src.attributes.uv.getY(i); }
      else { uv[i * 2] = 0; uv[i * 2 + 1] = 0; }
    }
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (src.index) geo.setIndex(src.index.clone());
    geos.push(geo.toNonIndexed());
  });
  const geo = mergeGeometries(geos);
  if (!map) geo.deleteAttribute('uv');
  normalize(geo, cfg);
  geo.computeVertexNormals();
  geo.userData.map = map;
  return geo;
}
function normalize(geo, cfg) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox, s = cfg.height / (bb.max.y - bb.min.y);
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.scale(s, s, s);
  if (cfg.rotY) geo.rotateY(cfg.rotY);
  if (cfg.y) geo.translate(0, cfg.y, 0);
}

export function animated(cfg, toon) {
  const g = gltfs[cfg.url];
  const model = SkeletonUtils.clone(g.scene);
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (cfg.show && !cfg.show.some((h) => o.name.startsWith(h)) && !(cfg.extra || []).includes(o.name)) { o.visible = false; return; }
    const m = o.material;
    o.material = toon(m.color.clone().lerp(new THREE.Color(1, 1, 1), cfg.bright || 0).getHex(), m.map ? { map: m.map } : {});
    o.frustumCulled = false;
  });
  model.updateMatrixWorld(true); // bones must have world matrices, or skinned bounds come out ~500x too big (model ends up a speck)
  const box = new THREE.Box3().setFromObject(model);
  const s = cfg.height / (box.max.y - box.min.y);
  model.scale.setScalar(s);
  model.position.y = -box.min.y * s + (cfg.y || 0);
  if (cfg.rotY) model.rotation.y = cfg.rotY;
  const mixer = new THREE.AnimationMixer(model);
  let cur = null;
  const play = (name, fade = 0.15, once = false) => {
    const clip = findClip(g.animations, name);
    if (!clip) return;
    const a = mixer.clipAction(clip);
    if (cur === a) return;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once;
    if (cur) a.crossFadeFrom(cur, fade, false);
    a.play(); cur = a;
  };
  return { model, mixer, play };
}
