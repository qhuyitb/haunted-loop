// GLB loading + two render paths:
//  - bakeStatic: skinned model frozen in one pose -> single vertex-colored geometry (cheap, for the swarm)
//  - animated: full skinned clone with an AnimationMixer (hero, elite, boss)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const gltfs = {};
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
  const geos = [], v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    const src = o.geometry, n = src.attributes.position.count;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = (Array.isArray(o.material) ? o.material[0] : o.material).color;
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, v);
      if (!Number.isFinite(v.x + v.y + v.z)) v.fromBufferAttribute(src.attributes.position, i); // unweighted vertex
      v.applyMatrix4(o.matrixWorld);
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (src.index) geo.setIndex(src.index.clone());
    geos.push(geo.toNonIndexed());
  });
  const geo = mergeGeometries(geos);
  normalize(geo, cfg);
  geo.computeVertexNormals();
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
    const m = o.material;
    o.material = toon(m.color.getHex(), m.map ? { map: m.map } : {});
    o.frustumCulled = false;
  });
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
