import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCarouselCardMotion,
  computeDockLeanAngle,
  computePaneParallax,
  computePixelCarouselLayout,
  computePlayerPaneTransform,
  resolvePixelCarouselTarget,
  resolvePlayerPaneTarget,
} from './m3Motion';

test('computeDockLeanAngle leans smoothly toward target tab direction and stays bounded', () => {
  assert.equal(computeDockLeanAngle(1, 1), 0);
  assert.ok(computeDockLeanAngle(0, 1) > 0);
  assert.ok(computeDockLeanAngle(3, 0) < 0);
  assert.ok(Math.abs(computeDockLeanAngle(0, 10)) <= 1.8);
});

test('computePaneParallax keeps active pane at full scale and depth-recedes adjacent panes', () => {
  assert.deepEqual(computePaneParallax(1, 1), { scale: 1, opacity: 1, y: 0 });
  const side = computePaneParallax(0.5, 0);
  assert.ok(side.scale < 1 && side.scale > 0.94);
  assert.ok(side.opacity < 1 && side.opacity > 0.78);
  assert.ok(side.y > 0 && side.y < 16);
  const far = computePaneParallax(3, 0);
  assert.equal(far.scale, 0.925);
  assert.equal(far.opacity, 0.62);
  assert.equal(far.y, 16);
});

test('computePlayerPaneTransform smoothly zooms focused pane and dezooms neighbors', () => {
  assert.deepEqual(computePlayerPaneTransform(1, 1), { scale: 1, opacity: 1, y: 0 });
  const half = computePlayerPaneTransform(0.5, 0);
  assert.equal(half.scale, 0.94);
  assert.equal(half.opacity, 0.68);
  assert.equal(half.y, 7);
  const side = computePlayerPaneTransform(2, 0);
  assert.equal(side.scale, 0.88);
  assert.equal(side.opacity, 0.36);
  assert.equal(side.y, 14);
});

test('resolvePlayerPaneTarget respects flick velocity and stays clamped to 0..2', () => {
  assert.equal(resolvePlayerPaneTarget(0.2, 0.95), 1);
  assert.equal(resolvePlayerPaneTarget(1.85, -0.9), 1);
  assert.equal(resolvePlayerPaneTarget(2.4, 1.5), 2);
  assert.equal(resolvePlayerPaneTarget(-0.3, -1.2), 0);
  assert.equal(resolvePlayerPaneTarget(1.4, 0), 1);
});

test('computeCarouselCardMotion produces centered focus and smooth directional parallax', () => {
  const center = computeCarouselCardMotion(0);
  assert.deepEqual(center, {
    scale: 1,
    translateY: 0,
    rotateZ: 0,
    opacity: 1,
    artworkShiftX: 0,
  });
  const right = computeCarouselCardMotion(1);
  assert.ok(right.scale < 1 && right.translateY > 0 && right.rotateZ > 0 && right.artworkShiftX < 0);
  const left = computeCarouselCardMotion(-1);
  assert.ok(left.scale < 1 && left.translateY > 0 && left.rotateZ < 0 && left.artworkShiftX > 0);
});

test('computePixelCarouselLayout fills exact container width and produces Large/Medium/Small Pixel cadence', () => {
  const start = computePixelCarouselLayout(6, 358, 0, 10);
  assert.equal(start.length, 6);
  assert.ok(start[0].width > start[1].width && start[1].width > start[2].width);
  assert.ok(start[2].borderRadius <= start[2].width * 0.5 + 0.01);
  assert.equal(start[0].labelOpacity, 1);
  assert.equal(start[2].labelOpacity, 0);
  const visibleStart = start.filter((s) => s.width > 0);
  const sumStart = visibleStart.reduce((acc, s) => acc + s.width, 0) + (visibleStart.length - 1) * 10;
  assert.ok(Math.abs(sumStart - 358) < 0.2, `expected ~358 got ${sumStart}`);

  const mid = computePixelCarouselLayout(6, 358, 1, 10);
  assert.ok(mid[1].isFocal && mid[1].width > mid[0].width && mid[1].width > mid[2].width);

  const end = computePixelCarouselLayout(6, 358, 5, 10);
  assert.ok(end[5].isFocal && end[5].width > end[4].width && end[4].width > end[3].width);
  const visibleEnd = end.filter((s) => s.width > 0);
  const sumEnd = visibleEnd.reduce((acc, s) => acc + s.width, 0) + (visibleEnd.length - 1) * 10;
  assert.ok(Math.abs(sumEnd - 358) < 0.2, `expected ~358 got ${sumEnd}`);
});

test('resolvePixelCarouselTarget snaps smoothly using flick velocity and bounds', () => {
  assert.equal(resolvePixelCarouselTarget(0.2, 0.9, 6), 1);
  assert.equal(resolvePixelCarouselTarget(2.8, -0.9, 6), 2);
  assert.equal(resolvePixelCarouselTarget(5.4, 1.5, 6), 5);
  assert.equal(resolvePixelCarouselTarget(-0.2, -1.2, 6), 0);
});
