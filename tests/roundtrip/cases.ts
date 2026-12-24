// Writes awkward models through the real export path, with what a correct reader must find in each file.
// check.py then opens every file with parsers that share no code with this app. Run: node tests/roundtrip/run.mjs
import '../setup';
import * as THREE from 'three';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { exportObject, UNIT_METRES, type ExportOptions } from '../../src/exporters';

interface Expect {
  /** bounding box in millimetres: x, y, z in the file's own axes once Z is up (glTF is turned back by the checker) */
  size: [number, number, number];
  /** solid volume in mm³; positive only when every triangle faces outwards */
  volume: number;
  bodies: number;
  triangles: number;
  /** part names (3MF and GLB) */
  names?: string[];
  /** colours that must be present, sRGB hex (3MF and GLB) */
  colours?: string[];
  tol?: number;
}
const mat = (hex = 0x808080) => new THREE.MeshStandardMaterial({ color: hex });
const mesh = (g: THREE.BufferGeometry, name: string, hex?: number) => { const m = new THREE.Mesh(g, mat(hex)); m.name = name; return m; };
/** An L-shaped wedge has no symmetry, so a mirrored or turned part can't look right by accident. Volume = 0.5·a·b·h. */
function wedge(a = 40, b = 20, h = 10) {
  const g = new THREE.BufferGeometry();
  const P = [[0, 0, 0], [a, 0, 0], [0, b, 0], [0, 0, h], [a, 0, h], [0, b, h]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
  g.setIndex([0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5]);
  g.computeVertexNormals();
  return g;
}
const Z: ExportOptions = { unit: 'mm', up: 'z' };

function cases(): Record<string, { object: THREE.Object3D; opts: ExportOptions; expect: Expect }> {
  const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.name = 'root'; g.add(...o); return g; };
  const mirrored = mesh(wedge(), 'mirrored'); mirrored.scale.x = -1;
  const deep = mesh(wedge(), 'deep'); const turn = group(deep); turn.rotation.z = Math.PI / 2; const big = group(turn); big.scale.set(2, 2, 3); big.updateMatrix();
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(10, 10, 10), mat(0x3366cc), 3); inst.name = 'bolt';
  for (let i = 0; i < 3; i++) inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 20, 0, 0));
  const two = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), [0xff0000, 0xff0000, 0x00ff00, 0x00ff00, 0x0000ff, 0x0000ff].map(mat)); two.name = 'dice';
  const skinned = (() => {
    const g = new THREE.BoxGeometry(10, 10, 10); const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
    const bone = new THREE.Bone(); bone.name = 'hip'; const s = new THREE.SkinnedMesh(g, mat()); s.name = 'arm'; s.add(bone); s.updateMatrixWorld(true);
    s.bind(new THREE.Skeleton([bone])); bone.scale.set(3, 1, 1); s.updateMatrixWorld(true); return s;
  })();
  const morph = (() => {
    const g = new THREE.BoxGeometry(10, 10, 10); const p = g.attributes.position; const d = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) d[i * 3] = p.getX(i); // doubles the width at weight 1
    g.morphAttributes.position = [new THREE.BufferAttribute(d, 3)]; g.morphTargetsRelative = true;
    const m = new THREE.Mesh(g, mat()); m.name = 'smile'; m.updateMorphTargets(); m.morphTargetInfluences![0] = 1; return m;
  })();
  const painted = mesh(new THREE.BoxGeometry(20, 20, 20).toNonIndexed(), 'painted');
  painted.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(36 * 3).map((_, i) => (i < 54 ? (i % 3 === 0 ? 1 : 0) : i % 3 === 2 ? 1 : 0)), 3));
  (painted.material as THREE.MeshStandardMaterial).vertexColors = true; (painted.material as THREE.MeshStandardMaterial).color.set(0xffffff);
  const b = mesh(new THREE.BoxGeometry(10, 10, 10), 'B', 0x00aa00); b.position.x = 30;
  const far = mesh(wedge(), 'far'); far.position.set(100000, 200000, 0);
  return {
    plain: { object: mesh(wedge(), 'wedge', 0xcc2200), opts: Z, expect: { size: [40, 20, 10], volume: 4000, bodies: 1, triangles: 8, names: ['wedge'], colours: ['cc2200'] } },
    mirrored: { object: group(mirrored), opts: Z, expect: { size: [40, 20, 10], volume: 4000, bodies: 1, triangles: 8 } },
    nested: { object: big, opts: Z, expect: { size: [40, 80, 30], volume: 48000, bodies: 1, triangles: 8, names: ['deep'] } },
    inches: { object: mesh(wedge(4, 2, 1), 'inch'), opts: { unit: 'in', up: 'z' }, expect: { size: [101.6, 50.8, 25.4], volume: 4 * 16387.064, bodies: 1, triangles: 8 } },
    metres_small: { object: mesh(wedge(0.0004, 0.0002, 0.0001234), 'tiny'), opts: { unit: 'm', up: 'z' }, expect: { size: [0.4, 0.2, 0.1234], volume: 0.5 * 0.4 * 0.2 * 0.1234, bodies: 1, triangles: 8, tol: 1e-3 } },
    y_up_print: { object: mesh(new THREE.BoxGeometry(1, 2, 0.5), 'stand'), opts: { unit: 'm', up: 'y', zUp: true }, expect: { size: [1000, 500, 2000], volume: 1e9, bodies: 1, triangles: 12 } },
    instanced: { object: group(inst), opts: Z, expect: { size: [50, 10, 10], volume: 3000, bodies: 3, triangles: 36, colours: ['3366cc'] } },
    multi_material: { object: two, opts: Z, expect: { size: [20, 20, 20], volume: 8000, bodies: 1, triangles: 12, colours: ['ff0000', '00ff00', '0000ff'] } },
    painted: { object: painted, opts: { ...Z, perTriangleColors: true }, expect: { size: [20, 20, 20], volume: 8000, bodies: 1, triangles: 12, colours: ['ff0000', '0000ff'] } },
    skinned: { object: group(skinned), opts: Z, expect: { size: [30, 10, 10], volume: 3000, bodies: 1, triangles: 12 } },
    morph: { object: group(morph), opts: Z, expect: { size: [20, 10, 10], volume: 2000, bodies: 1, triangles: 12 } },
    two_parts: { object: group(mesh(new THREE.BoxGeometry(10, 10, 10), 'A & <Köln> "1"\u0007', 0xaa0000), b), opts: Z, expect: { size: [40, 10, 10], volume: 2000, bodies: 2, triangles: 24, names: ['A & <Köln> "1"', 'B'], colours: ['aa0000', '00aa00'] } },
    far_away: { object: group(far), opts: Z, expect: { size: [40, 20, 10], volume: 4000, bodies: 1, triangles: 8, tol: 2e-3 } },
  };
}

const out = process.argv[2]; mkdirSync(out, { recursive: true });
const manifest: any[] = [];
for (const [name, c] of Object.entries(cases())) for (const fmt of ['stl', 'stl-ascii', '3mf', 'glb'] as const) {
  const file = `${name}.${fmt === 'stl-ascii' ? 'ascii.stl' : fmt}`;
  try {
    writeFileSync(join(out, file), Buffer.from(await (await exportObject(c.object, fmt, c.opts)).arrayBuffer()));
    manifest.push({ name, fmt, file, ...c.expect, unit: c.opts.unit, k: UNIT_METRES[c.opts.unit!] });
  } catch (e: any) { manifest.push({ name, fmt, file, error: String(e?.message || e) }); }
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
