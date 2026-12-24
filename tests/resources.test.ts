import './setup';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFiles, filePaths, type LoadOptions } from '../src/loaders';

// Which file a model's texture reference picks. Images are not decoded: only the chosen path matters here.
(globalThis as any).document = {
  baseURI: 'http://localhost/',
  createElementNS: () => {
    const on: Record<string, () => void> = {};
    return { addEventListener: (k: string, f: () => void) => { on[k] = f; }, removeEventListener() {}, set src(u: string) { setTimeout(() => on[u.startsWith('data:,') ? 'error' : 'load']?.()); } };
  },
};
const file = (path: string, text = 'x') => { const f = new File([text], path.split('/').pop()!); filePaths.set(f, path); return f; };
const obj = (path: string, mtl: string) => file(path, `mtllib ${mtl}\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl m\nf 1 2 3\n`);
const mtl = (path: string, map: string) => file(path, `newmtl m\nKd 1 1 1\nmap_Kd ${map}\n`);
const open = async (files: File[], opts?: LoadOptions) => { const error = console.error; console.error = () => {}; try { return await loadFiles(files, undefined, undefined, opts); } finally { console.error = error; } };
const pick = (r: Awaited<ReturnType<typeof open>>) => r.resources.map((x) => [x.status, x.resolved, !!x.ambiguous]);

test('a texture is found by its path next to the model, whatever the letter case or slashes', async () => {
  const r = await open([obj('pack/a.obj', 'a.mtl'), mtl('pack/a.mtl', 'Textures\\Wood.PNG'), file('pack/textures/wood.png'), file('other/textures/wood.png')]);
  assert.deepEqual(pick(r), [['loaded', 'pack/textures/wood.png', false]]);
  assert.deepEqual(r.warnings, []);
});

test('percent-encoded references match files with spaces, in the right folder', async () => {
  const r = await open([obj('a.obj', 'a.mtl'), mtl('a.mtl', 'my%20maps/red%20oak.png'), file('red oak.png'), file('my maps/red oak.png')]);
  assert.deepEqual(pick(r), [['loaded', 'my maps/red oak.png', false]]);
});

test('a percent sign that is not an encoding is an ordinary character', async () => {
  const r = await open([obj('a.obj', 'a.mtl'), mtl('a.mtl', 'maps/50%grey.png'), file('50%grey.png')]);
  assert.deepEqual(pick(r), [['loaded', '50%grey.png', false]]);
});

test('a moved texture is found by name; when several fit, the choice is reported', async () => {
  const files = [obj('car/a.obj', 'a.mtl'), mtl('car/a.mtl', 'C:/Users/me/maps/skin.png'), file('car/skin.png')];
  assert.deepEqual(pick(await open(files)).map((x) => [x[0], x[1]]), [['blocked', undefined]].slice(1).concat([['loaded', 'car/skin.png']]));
  const r = await open([obj('car/a.obj', 'a.mtl'), mtl('car/a.mtl', 'gone/skin.png'), file('bus/skin.png'), file('car/skin.png')]);
  assert.deepEqual(pick(r), [['loaded', 'car/skin.png', true]]);
  assert.match(r.warnings.join(), /Several files are named skin\.png; used car\/skin\.png/);
});

test('two models with a same-named material file each use their own', async () => {
  const r = await open([obj('one/m.obj', 'm.mtl'), mtl('one/m.mtl', 'one.png'), file('one/one.png'), obj('two/m.obj', 'm.mtl'), mtl('two/m.mtl', 'two.png'), file('two/two.png')]);
  assert.deepEqual(r.resources.map((x) => x.resolved), ['one/one.png', 'two/two.png']);
});

test('textures are looked up from the material file, not from the model', async () => {
  const r = await open([obj('a.obj', 'mats/a.mtl'), mtl('mats/a.mtl', 'skin.png'), file('skin.png'), file('mats/skin.png')]);
  assert.deepEqual(pick(r), [['loaded', 'mats/skin.png', false]]);
});

test('a missing texture is named, and the model still opens', async () => {
  const r = await open([obj('a.obj', 'a.mtl'), mtl('a.mtl', 'gone.png')]);
  assert.deepEqual(pick(r), [['missing', undefined, false]]);
  assert.match(r.warnings.join(), /Missing file: gone\.png \(needed by a\.obj\)/);
});

test('files on this device never fetch from other websites unless allowed', async () => {
  const files = () => [obj('a.obj', 'a.mtl'), mtl('a.mtl', 'https://example.com/track.png')];
  const r = await open(files());
  assert.deepEqual(pick(r), [['blocked', undefined, false]]);
  assert.match(r.warnings.join(), /Blocked a request to another website/);
  assert.deepEqual(pick(await open(files(), { allowRemote: true })), [['loaded', undefined, false]]);
});

test('a model opened from the web finds its textures relative to its address', async () => {
  const r = await open([obj('a.obj', 'a.mtl'), mtl('a.mtl', 'maps/skin.png')], { baseUrl: 'https://example.com/models/a.obj' });
  assert.deepEqual(pick(r), [['loaded', 'https://example.com/models/maps/skin.png', false]]);
});
