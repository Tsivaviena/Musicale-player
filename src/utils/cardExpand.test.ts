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

test('computeExpressivePageMotion keeps active pane crisp and sculpts mid-flight panes', () => {
  assert.deepEqual(computeExpressivePageMotion(1, 1), {
    scale: 1,
    opacity: 1,
    y: 0,
    borderRadius: 0,
    rotateZ: 0,
  });

  const rightMid = computeExpressivePageMotion(0.5, 1);
  assert.ok(rightMid.scale < 1 && rightMid.scale > 0.91);
  assert.ok(rightMid.opacity < 1 && rightMid.opacity > 0.45);
  assert.ok(rightMid.borderRadius > 0);
  assert.ok(rightMid.rotateZ > 0);

  const leftFar = computeExpressivePageMotion(2, 0);
  assert.equal(leftFar.scale, 0.912);
  assert.equal(leftFar.opacity, 0.46);
  assert.equal(leftFar.y, 14);
  assert.equal(leftFar.borderRadius, 28);
  assert.equal(leftFar.rotateZ, -0.85);
});
