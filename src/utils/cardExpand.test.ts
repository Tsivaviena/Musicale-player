import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeContainerClipInset,
  computeExpressivePageMotion,
  FULLSCREEN_CLIP_INSET,
  shouldShowHeroPopup,
} from './cardExpand';

test('shouldShowHeroPopup shows hero player everywhere except Paramètres', () => {
  assert.equal(shouldShowHeroPopup('hero', 'home'), true);
  assert.equal(shouldShowHeroPopup('hero', 'library'), true);
  assert.equal(shouldShowHeroPopup('hero', 'playlists'), true);
  assert.equal(shouldShowHeroPopup('hero', 'settings'), false);
  assert.equal(shouldShowHeroPopup('dock', 'home'), false);
  assert.equal(shouldShowHeroPopup('fullscreen', 'library'), false);
  assert.equal(shouldShowHeroPopup('none', 'home'), false);
});

test('computeContainerClipInset matches exact screen bounds and clamps safely', () => {
  const clip = computeContainerClipInset(
    { top: 120, left: 16, width: 173, height: 173, radius: 24 },
    390,
    844
  );
  assert.equal(clip, 'inset(120.0px 201.0px 551.0px 16.0px round 24px)');
  assert.equal(FULLSCREEN_CLIP_INSET, 'inset(0px 0px 0px 0px round 0px)');

  const clamped = computeContainerClipInset(
    { top: -20, left: -10, width: 500, height: 950, radius: 28 },
    390,
    844
  );
  assert.equal(clamped, 'inset(0.0px 0.0px 0.0px 0.0px round 28px)');
});

test('computeExpressivePageMotion creates asymmetric lift/rise portal deck transitions', () => {
  assert.deepEqual(computeExpressivePageMotion(1, 1), {
    scale: 1,
    opacity: 1,
    y: 0,
    borderRadius: 0,
    rotateZ: 0,
  });

  // Incoming right pane rises from below (positive y)
  const rightMid = computeExpressivePageMotion(0.5, 1);
  assert.ok(rightMid.scale < 1 && rightMid.scale > 0.9);
  assert.ok(rightMid.opacity < 1 && rightMid.opacity > 0.4);
  assert.ok(rightMid.y > 0);
  assert.ok(rightMid.borderRadius > 0);
  assert.ok(rightMid.rotateZ > 0);

  // Outgoing left pane lifts upward (negative y) and recedes deeper
  const leftFar = computeExpressivePageMotion(2, 0);
  assert.equal(leftFar.scale, 0.88);
  assert.equal(leftFar.opacity, 0.35);
  assert.equal(leftFar.y, -26);
  assert.equal(leftFar.borderRadius, 34);
  assert.equal(leftFar.rotateZ, -1.35);
});
