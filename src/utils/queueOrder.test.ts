import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDisplacedOffsetY,
  computeDropIndex,
  reorderList,
} from './queueOrder';

test('reorderList moves items cleanly without mutating the source array', () => {
  const original = ['a', 'b', 'c', 'd'];
  assert.deepEqual(reorderList(original, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(reorderList(original, 3, 1), ['a', 'd', 'b', 'c']);
  assert.deepEqual(reorderList(original, 2, 2), ['a', 'b', 'c', 'd']);
  assert.deepEqual(original, ['a', 'b', 'c', 'd']);
});

test('reorderList clamps out-of-range indices safely', () => {
  assert.deepEqual(reorderList(['a', 'b', 'c'], -5, 99), ['b', 'c', 'a']);
  assert.deepEqual(reorderList(['only'], 0, 3), ['only']);
});

test('computeDropIndex resolves target slot from drag distance and clamps to list bounds', () => {
  assert.equal(computeDropIndex(1, 0, 64, 5), 1);
  assert.equal(computeDropIndex(1, 70, 64, 5), 2);
  assert.equal(computeDropIndex(1, 140, 64, 5), 3);
  assert.equal(computeDropIndex(1, -130, 64, 5), 0);
  assert.equal(computeDropIndex(3, 500, 64, 5), 4);
});

test('computeDisplacedOffsetY shifts only rows between drag source and destination', () => {
  // Dragging index 1 down to index 3: indices 2 and 3 move UP by -64
  assert.equal(computeDisplacedOffsetY(0, 1, 3, 64), 0);
  assert.equal(computeDisplacedOffsetY(1, 1, 3, 64), 0);
  assert.equal(computeDisplacedOffsetY(2, 1, 3, 64), -64);
  assert.equal(computeDisplacedOffsetY(3, 1, 3, 64), -64);
  assert.equal(computeDisplacedOffsetY(4, 1, 3, 64), 0);

  // Dragging index 3 up to index 1: indices 1 and 2 move DOWN by +64
  assert.equal(computeDisplacedOffsetY(0, 3, 1, 64), 0);
  assert.equal(computeDisplacedOffsetY(1, 3, 1, 64), 64);
  assert.equal(computeDisplacedOffsetY(2, 3, 1, 64), 64);
  assert.equal(computeDisplacedOffsetY(3, 3, 1, 64), 0);
});
