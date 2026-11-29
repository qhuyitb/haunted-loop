// Slim a GLB: keep only the named animations (substring match on the clip tail, none = drop all),
// drop data nothing references any more, repack the binary chunk.
// usage: node tools/slim-glb.mjs in.glb out.glb [clip,clip,...]
import fs from 'fs';
const [inp, out, keepArg = ''] = process.argv.slice(2);
const keep = keepArg ? keepArg.split(',').map((s) => s.toLowerCase()) : [];
const b = fs.readFileSync(inp);
const jlen = b.readUInt32LE(12);
const j = JSON.parse(b.slice(20, 20 + jlen).toString());
const binStart = 20 + jlen + 8, bin = b.slice(binStart, binStart + b.readUInt32LE(20 + jlen));

const tail = (n) => n.toLowerCase().split('|').pop();
j.animations = (j.animations || []).filter((a) => keep.some((k) => tail(a.name) === k));

// collect used accessors / bufferViews
const usedAcc = new Set(), usedBV = new Set();
for (const m of j.meshes || []) for (const p of m.primitives) {
  Object.values(p.attributes).forEach((a) => usedAcc.add(a));
  if (p.indices !== undefined) usedAcc.add(p.indices);
  for (const t of p.targets || []) Object.values(t).forEach((a) => usedAcc.add(a));
}
for (const s of j.skins || []) if (s.inverseBindMatrices !== undefined) usedAcc.add(s.inverseBindMatrices);
for (const a of j.animations) for (const s of a.samplers) { usedAcc.add(s.input); usedAcc.add(s.output); }
for (const i of j.images || []) if (i.bufferView !== undefined) usedBV.add(i.bufferView);
for (const a of usedAcc) { const acc = j.accessors[a]; if (acc.bufferView !== undefined) usedBV.add(acc.bufferView); }

// repack buffer views
const bvMap = new Map(), chunks = []; let off = 0;
const newBV = [];
[...usedBV].sort((x, y) => x - y).forEach((i) => {
  const v = j.bufferViews[i], data = bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; }
  bvMap.set(i, newBV.length); newBV.push({ ...v, buffer: 0, byteOffset: off }); chunks.push(data); off += data.length;
});
const accMap = new Map(), newAcc = [];
[...usedAcc].sort((x, y) => x - y).forEach((i) => { const a = { ...j.accessors[i] }; if (a.bufferView !== undefined) a.bufferView = bvMap.get(a.bufferView); accMap.set(i, newAcc.length); newAcc.push(a); });
for (const m of j.meshes || []) for (const p of m.primitives) {
  for (const k in p.attributes) p.attributes[k] = accMap.get(p.attributes[k]);
  if (p.indices !== undefined) p.indices = accMap.get(p.indices);
  for (const t of p.targets || []) for (const k in t) t[k] = accMap.get(t[k]);
}
for (const s of j.skins || []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = accMap.get(s.inverseBindMatrices);
for (const a of j.animations) for (const s of a.samplers) { s.input = accMap.get(s.input); s.output = accMap.get(s.output); }
for (const i of j.images || []) if (i.bufferView !== undefined) i.bufferView = bvMap.get(i.bufferView);
j.accessors = newAcc; j.bufferViews = newBV;
if (!j.animations.length) delete j.animations;
const newBin = Buffer.concat(chunks); const binPad = Buffer.concat([newBin, Buffer.alloc((4 - (newBin.length % 4)) % 4)]);
j.buffers = [{ byteLength: binPad.length }];
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const hdr = Buffer.alloc(12); hdr.writeUInt32LE(0x46546c67, 0); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(12 + 8 + js.length + 8 + binPad.length, 8);
const ch = (len, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(len, 0); c.writeUInt32LE(type, 4); return c; };
fs.writeFileSync(out, Buffer.concat([hdr, ch(js.length, 0x4e4f534a), js, ch(binPad.length, 0x004e4942), binPad]));
console.log(out, (b.length / 1024 | 0) + 'KB ->', (fs.statSync(out).size / 1024 | 0) + 'KB', 'anims:', (j.animations || []).map((a) => tail(a.name)).join(','));
