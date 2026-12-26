import assert from 'node:assert/strict';
import test from 'node:test';
import { computeDockLeanAngle, computePaneParallax } from './m3Motion';

test('computeDockLeanAngle leans smoothly toward target tab direction and stays bounded', () => {
  assert.equal(computeDockLeanAngle(1, 1), 0);
  assert.ok(computeDockLeanAngle(0, 1) > 0);
  assert.ok(computeDockLeanAngle(3, 0) < 0);
  assert.ok(Math.abs(computeDockLeanAngle(0, 10)) <= 1.8);
});

test('computePaneParallax keeps active pane at full scale and depth-recedes adjacent panes', () => {
  assert.deepEqual(computePaneParallax(1, 1), { scale: 1, opacity: 1 });
  const side = computePaneParallax(0.5, 0);
  assert.ok(side.scale < 1 && side.scale > 0.94);
  assert.ok(side.opacity < 1 && side.opacity > 0.7);
  const far = computePaneParallax(3, 0);
  assert.equal(far.scale, 0.955);
  assert.equal(far.opacity, 0.72);
});
