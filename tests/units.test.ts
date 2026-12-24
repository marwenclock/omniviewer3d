import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { guessUnit, rememberPref, forgetPref, rememberedPref, defaultUp, UNIT_SOURCE_LABEL } from '../src/units';

const box = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
beforeEach(() => box.clear());

const got = (ext: string, size: number, declared?: any) => { const g = guessUnit(ext, size, declared); return [g.unit, g.source, g.suggest?.unit]; };

test('a unit written in the file wins over a saved default and over the size', () => {
  rememberPref('3mf', { unit: 'cm' });
  assert.deepEqual(got('3mf', 0.01, 'in'), ['in', 'declared', undefined]);
});

test('a saved default wins over the size and is named as such', () => {
  rememberPref('stl', { unit: 'in' });
  assert.deepEqual(got('stl', 0.01), ['in', 'saved', undefined]);
  assert.deepEqual(got('obj', 100), ['mm', 'format', undefined], 'other formats are not affected');
  forgetPref('stl', 'unit');
  assert.deepEqual(got('stl', 100), ['mm', 'format', undefined]);
});

test('print and CAD formats: the size decides between usual, guessed and suggested', () => {
  assert.deepEqual(got('stl', 0.49), ['m', 'guess', 'mm']);
  assert.deepEqual(got('stl', 0.5), ['mm', 'guess', 'in']);
  assert.deepEqual(got('stl', 24.9), ['mm', 'guess', 'in']);
  assert.deepEqual(got('stl', 25), ['mm', 'format', undefined]);
  assert.deepEqual(got('stl', 5000), ['mm', 'format', undefined]);
  assert.deepEqual(got('stl', 5001), ['mm', 'guess', 'm']);
});

test('scene formats are metres, with a suggestion when huge', () => {
  assert.deepEqual(got('glb', 2), ['m', 'format', undefined]);
  assert.deepEqual(got('fbx', 201), ['m', 'guess', 'cm']);
});

test('an empty model or unknown format never becomes a guess', () => {
  assert.deepEqual(got('stl', 0), ['mm', 'format', undefined]);
  assert.deepEqual(got('stl', NaN), ['mm', 'format', undefined]);
  assert.deepEqual(got('xyz', 0.001), ['mm', 'format', undefined]);
});

test('up axis: saved separately from the unit', () => {
  assert.equal(defaultUp('stl'), 'z'); assert.equal(defaultUp('glb'), 'y');
  rememberPref('stl', { unit: 'cm' }); rememberPref('stl', { up: 'y' });
  assert.deepEqual(rememberedPref('stl'), { unit: 'cm', up: 'y' });
  forgetPref('stl', 'up');
  assert.equal(defaultUp('stl'), 'z'); assert.equal(rememberedPref('stl').unit, 'cm');
});

test('damaged saved settings are ignored', () => {
  for (const bad of ['{oops', 'null']) { box.set('omniview.fmt.stl', bad); assert.deepEqual(got('stl', 100), ['mm', 'format', undefined]); assert.equal(defaultUp('stl'), 'z'); }
});

test('every source has wording for the panel', () => {
  for (const s of ['declared', 'saved', 'format', 'guess', 'user', 'new'] as const) assert.ok(UNIT_SOURCE_LABEL[s]);
});
