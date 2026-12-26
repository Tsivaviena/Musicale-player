import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSheetVisuals,
  computeVelocityY,
  rubberBandOffset,
  shouldDismissSheet,
  shouldDismissSheetBidirectional,
  shouldStartSheetDrag,
} from './sheetGesture';

test('computeVelocityY returns positive velocity for downward flick', () => {
  const velocity = computeVelocityY([
    { y: 100, time: 0 },
    { y: 150, time: 40 },
    { y: 210, time: 80 },
  ]);
  assert.ok(velocity > 1000, `Expected > 1000 px/s, got ${velocity}`);
});

test('computeVelocityY returns 0 when insufficient samples', () => {
  assert.equal(computeVelocityY([]), 0);
  assert.equal(computeVelocityY([{ y: 50, time: 10 }]), 0);
});

test('rubberBandOffset tracks 1:1 downward and resists upward pulls', () => {
  assert.equal(rubberBandOffset(120), 120);
  assert.equal(rubberBandOffset(0), 0);
  const up = rubberBandOffset(-100);
  assert.ok(up < 0 && up > -20, `Expected soft resistance, got ${up}`);
});

test('shouldStartSheetDrag locks vertical drag and respects scrollable panes', () => {
  assert.equal(shouldStartSheetDrag(2, 3, false, 0), 'undecided');
  assert.equal(shouldStartSheetDrag(30, 6, false, 0), 'cancel');
  assert.equal(shouldStartSheetDrag(4, 24, false, 0), 'drag');
  assert.equal(shouldStartSheetDrag(2, 24, true, 40), 'cancel');
  assert.equal(shouldStartSheetDrag(2, -24, true, 0), 'cancel');
  assert.equal(shouldStartSheetDrag(2, 24, true, 0), 'drag');
});

test('shouldDismissSheet distinguishes fast flick, slow deep drag, and snap-back', () => {
  assert.equal(shouldDismissSheet(42, 780, 844).dismiss, true);
  assert.equal(shouldDismissSheet(42, 780, 844).reason, 'velocity');
  assert.equal(shouldDismissSheet(220, 80, 844).dismiss, true);
  assert.equal(shouldDismissSheet(220, 80, 844).reason, 'distance');
  assert.equal(shouldDismissSheet(70, 50, 844).dismiss, false);
  assert.equal(shouldDismissSheet(70, 50, 844).reason, 'snap-back');
  assert.equal(shouldDismissSheet(240, -600, 844).dismiss, false);
});

test('shouldDismissSheetBidirectional routes down drags to dock and up drags to hero', () => {
  const down = shouldDismissSheetBidirectional(190, 120, 844);
  assert.equal(down.dismiss, true);
  assert.equal(down.target, 'dock');

  const up = shouldDismissSheetBidirectional(-190, -120, 844);
  assert.equal(up.dismiss, true);
  assert.equal(up.target, 'hero');

  const upFlick = shouldDismissSheetBidirectional(-48, -760, 844);
  assert.equal(upFlick.dismiss, true);
  assert.equal(upFlick.target, 'hero');

  const stay = shouldDismissSheetBidirectional(30, 40, 844);
  assert.equal(stay.dismiss, false);
  assert.equal(stay.target, null);
});

test('computeSheetVisuals smoothly shrinks, rounds corners, and fades backdrop symmetrically', () => {
  const rest = computeSheetVisuals(0, 844);
  assert.equal(rest.scale, 1);
  assert.equal(rest.borderRadius, 0);
  assert.equal(rest.backdropOpacity, 1);

  const midDown = computeSheetVisuals(220, 844);
  const midUp = computeSheetVisuals(-220, 844);
  assert.ok(midDown.scale < 1 && midDown.scale > 0.86);
  assert.equal(midDown.scale, midUp.scale);
  assert.equal(midDown.borderRadius, 34);
  assert.equal(midUp.borderRadius, 34);
  assert.ok(midDown.backdropOpacity < 0.6 && midDown.backdropOpacity > 0.2);
});
