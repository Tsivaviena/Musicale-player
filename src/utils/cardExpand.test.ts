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

test('computeExpressivePageMotion delivers silky symmetric zoom/dezoom lens transitions', () => {
  assert.deepEqual(computeExpressivePageMotion(1, 1), {
    scale: 1,
    opacity: 1,
    y: 0,
    borderRadius: 0,
    rotateZ: 0,
  });

  const mid = computeExpressivePageMotion(0.5, 1);
  assert.ok(mid.scale < 1 && mid.scale > 0.88);
  assert.ok(mid.opacity < 1 && mid.opacity > 0.38);
  assert.ok(mid.y > 0 && mid.y < 14);
  assert.equal(mid.borderRadius, 0);
  assert.equal(mid.rotateZ, 0);

  // Symmetric depth at distance >= 1
  const leftFar = computeExpressivePageMotion(2, 0);
  const rightFar = computeExpressivePageMotion(0, 2);
  assert.deepEqual(leftFar, rightFar);
  assert.equal(leftFar.scale, 0.885);
  assert.equal(leftFar.opacity, 0.38);
  assert.equal(leftFar.y, 14);
});
