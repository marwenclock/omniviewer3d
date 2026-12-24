import { test } from 'node:test';
import assert from 'node:assert/strict';
import { History, type Action } from '../src/history';

/** A counter with undoable steps: value is the scene, log shows what was released. */
function scene() {
  const s = { value: 0, released: [] as string[] };
  const add = (n: number, extra: Partial<Action> = {}): Action => ({
    label: `add ${n}`, undo: () => { s.value -= n; }, redo: () => { s.value += n; },
    dispose: (applied) => s.released.push(`${n}:${applied}`), ...extra,
  });
  return { s, add, h: new History() };
}

test('undo and redo walk the same states in both directions', () => {
  const { s, add, h } = scene();
  h.run(add(1)); h.run(add(10)); h.run(add(100));
  assert.deepEqual(h.labels, ['add 100', 'add 10', 'add 1']);
  h.undo(); h.undo();
  assert.equal(s.value, 1); assert.equal(h.nextRedo, 'add 10');
  h.redo(); h.redo(); h.redo();
  assert.equal(s.value, 111); assert.equal(h.canRedo, false);
});

test('a new edit after undo drops the redo branch and releases it', () => {
  const { s, add, h } = scene();
  h.run(add(1)); h.run(add(10)); h.undo(); h.run(add(5));
  assert.equal(h.canRedo, false); assert.equal(s.value, 6);
  assert.deepEqual(s.released, ['10:false']);
});

test('dirty follows the saved state, and stays set when that state is gone', () => {
  const { add, h } = scene();
  assert.equal(h.dirty, false);
  h.run(add(1)); assert.equal(h.dirty, true);
  h.markClean(); assert.equal(h.dirty, false);
  h.undo(); assert.equal(h.dirty, true);
  h.redo(); assert.equal(h.dirty, false);
  h.undo(); h.run(add(2)); h.undo();
  assert.equal(h.dirty, true, 'the saved state was on the dropped redo branch');
});

test('undoing everything left is still dirty when the oldest steps were dropped', () => {
  const { s, add, h } = scene();
  h.limit = 2;
  h.run(add(1)); h.run(add(10)); h.run(add(100));
  h.undo(); h.undo();
  assert.equal(h.canUndo, false); assert.equal(s.value, 1);
  assert.equal(h.dirty, true, 'the first edit is still applied, so the scene is not as opened');
});

test('a saved state that becomes the oldest one reachable still counts as saved', () => {
  const { add, h } = scene();
  h.limit = 2;
  h.run(add(1)); h.markClean(); h.run(add(10)); h.run(add(100));
  h.undo(); h.undo();
  assert.equal(h.dirty, false);
  h.redo(); h.redo(); h.run(add(1000)); h.undo(); h.undo();
  assert.equal(h.dirty, true, 'one step further the saved state can no longer be reached');
});

test('the memory budget drops the oldest snapshots but always keeps the last step', () => {
  const { s, add, h } = scene();
  h.byteBudget = 100;
  h.run(add(1, { bytes: 60 })); h.run(add(2, { bytes: 60 }));
  assert.deepEqual(h.labels, ['add 2']); assert.deepEqual(s.released, ['1:true']);
  h.run(add(3, { bytes: 500 }));
  assert.deepEqual(h.labels, ['add 3']);
});

test('a batch is one step, undone in reverse order; an empty batch adds nothing', () => {
  const order: string[] = [], h = new History();
  const act = (n: string): Action => ({ label: n, undo: () => order.push('-' + n), redo: () => order.push('+' + n) });
  h.batch('both', () => { h.run(act('a')); h.batch('inner', () => h.run(act('b'))); });
  h.batch('nothing', () => {});
  assert.deepEqual(h.labels, ['both']);
  h.undo(); h.redo();
  assert.deepEqual(order, ['+a', '+b', '-b', '-a', '+a', '+b']);
});

test('a batch that fails halfway leaves the scene as it was', () => {
  const { s, add, h } = scene();
  assert.throws(() => h.batch('broken', () => { h.run(add(1)); throw new Error('no'); }), /no/);
  assert.equal(s.value, 0); assert.equal(h.canUndo, false); assert.equal(h.dirty, false);
  h.run(add(2)); assert.deepEqual(h.labels, ['add 2'], 'later edits are recorded normally');
});

test('each document tab keeps its own stack and saved state', () => {
  const { add, h } = scene();
  h.limit = 1;
  h.run(add(1)); h.run(add(2));
  const first = h.snapshot();
  h.clear(); first.done = [...first.done];
  assert.equal(h.dirty, false);
  h.restore(first); h.undo();
  assert.equal(h.dirty, true);
});
