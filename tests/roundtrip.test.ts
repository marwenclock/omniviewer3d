import './setup';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { unzipSync, strFromU8 } from 'fflate';
import { exportObject } from '../src/exporters';

// One test per mismatch found by reading exports back with independent parsers (tests/roundtrip/run.mjs, 24 December 2026).

const box = (name = 'part', color = 0x808080) => { const m = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshStandardMaterial({ color })); m.name = name; return m; };
const wrap = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const bytes = async (o: THREE.Object3D, id: any, opts: any = {}) => new Uint8Array(await (await exportObject(o, id, { unit: 'mm', up: 'z', ...opts })).arrayBuffer());

/** Triangle count, X width and signed volume of a binary STL. */
function readStl(b: Uint8Array) {
  const d = new DataView(b.buffer, b.byteOffset), n = d.getUint32(80, true);
  let volume = 0, lo = Infinity, hi = -Infinity;
  for (let t = 0; t < n; t++) {
    const p = [0, 1, 2].map((k) => new THREE.Vector3(...[0, 4, 8].map((o) => d.getFloat32(96 + t * 50 + k * 12 + o, true)) as [number, number, number]));
    for (const v of p) { lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); }
    volume += p[0].dot(p[1].clone().cross(p[2])) / 6;
  }
  return { n, width: Math.round((hi - lo) * 1e3) / 1e3, volume: Math.round(volume) };
}
const read3mf = (b: Uint8Array) => strFromU8(unzipSync(b)['3D/3dmodel.model']);
const width3mf = (x: string) => { const v = [...x.matchAll(/<vertex x="([^"]+)"/g)].map((m) => +m[1]); return Math.max(...v) - Math.min(...v); };

function instanced() {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshStandardMaterial(), 3); m.name = 'bolt';
  for (let i = 0; i < 3; i++) m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 20, 0, 0));
  return m;
}
function skinned() {
  const g = new THREE.BoxGeometry(10, 10, 10), n = g.attributes.position.count;
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  const bone = new THREE.Bone(), s = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial());
  s.add(bone); s.updateMatrixWorld(true); s.bind(new THREE.Skeleton([bone])); bone.scale.x = 3; s.updateMatrixWorld(true);
  return s;
}
function morphed() {
  const m = box('smile'), p = m.geometry.attributes.position, d = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) d[i * 3] = p.getX(i);
  m.geometry.morphAttributes.position = [new THREE.BufferAttribute(d, 3)]; m.geometry.morphTargetsRelative = true;
  m.updateMorphTargets(); m.morphTargetInfluences![0] = 1;
  return m;
}

test('a mirrored part is not written inside out, and the open model is untouched', async () => {
  const m = box(); m.scale.x = -1;
  const before = Array.from(m.geometry.index!.array);
  assert.deepEqual(readStl(await bytes(wrap(m), 'stl')), { n: 12, width: 10, volume: 1000 });
  assert.deepEqual(Array.from(m.geometry.index!.array), before);
});

test('every copy of an instanced part is written', async () => {
  assert.deepEqual(readStl(await bytes(wrap(instanced()), 'stl')), { n: 36, width: 50, volume: 3000 });
  assert.equal([...read3mf(await bytes(wrap(instanced()), '3mf')).matchAll(/<object /g)].length, 3);
  const glb = Buffer.from(await bytes(wrap(instanced()), 'glb')).toString('latin1');
  assert.ok(!glb.includes('EXT_mesh_gpu_instancing'), 'plain nodes, readable by every glTF program');
});

test('posed and blended shapes are written as shown', async () => {
  assert.equal(width3mf(read3mf(await bytes(wrap(skinned()), '3mf'))), 30);
  assert.equal(readStl(await bytes(wrap(skinned()), 'stl')).width, 30);
  assert.equal(width3mf(read3mf(await bytes(wrap(morphed()), '3mf'))), 20);
  assert.equal(readStl(await bytes(wrap(morphed()), 'stl')).width, 20);
});

test('3MF: a small part in metres keeps its exact size', async () => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.0001234, 0.001, 0.001), new THREE.MeshStandardMaterial());
  assert.ok(Math.abs(width3mf(read3mf(await bytes(wrap(m), '3mf', { unit: 'm' }))) - 0.0001234) < 2e-8);
});

test('3MF: a part with several materials keeps every colour on the right triangles', async () => {
  const m = box(); (m as any).material = [0xff0000, 0xff0000, 0x00ff00, 0x00ff00, 0x0000ff, 0x0000ff].map((color) => new THREE.MeshStandardMaterial({ color }));
  const x = read3mf(await bytes(wrap(m), '3mf'));
  const colours = [...x.matchAll(/displaycolor="#(\w{6})/g)].map((c) => c[1]);
  const own = +x.match(/pindex="(\d+)"/)![1];
  const used = [...x.matchAll(/<triangle [^>]*>/g)].map((t) => colours[+(t[0].match(/p1="(\d+)"/)?.[1] ?? own)]);
  assert.deepEqual(used, ['FF0000', '00FF00', '0000FF'].flatMap((c) => Array(4).fill(c)));
});

test('3MF: control characters in a name do not make the file unreadable', async () => {
  const x = read3mf(await bytes(wrap(box('A & <B>\u0007')), '3mf'));
  assert.ok(x.includes('name="A &amp; &lt;B&gt;"'));
});
