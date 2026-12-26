import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeMorphGeometry,
  resolveMorphTarget,
  surfaceToMorphProgress,
} from './playerMorph';

test('surfaceToMorphProgress maps dock (-1), fullscreen (0), hero (+1)', () => {
  assert.equal(surfaceToMorphProgress('dock'), -1);
  assert.equal(surfaceToMorphProgress('fullscreen'), 0);
  assert.equal(surfaceToMorphProgress('hero'), 1);
});

test('computeMorphGeometry smoothly interpolates across all three anchors', () => {
  const dock = computeMorphGeometry(-1, 390, 844, 0, 0);
  const midDown = computeMorphGeometry(-0.5, 390, 844, 0, 0);
  const full = computeMorphGeometry(0, 390, 844, 0, 0);
  const midUp = computeMorphGeometry(0.5, 390, 844, 0, 0);
  const hero = computeMorphGeometry(1, 390, 844, 0, 0);

  // Fullscreen fills viewport
  assert.equal(full.top, 0);
  assert.equal(full.left, 0);
  assert.equal(full.width, 390);
  assert.equal(full.height, 844);
  assert.equal(full.borderRadius, 0);
  assert.equal(full.fullContentOpacity, 1);

  // Dock sits near bottom compactly with dock bar visible
  assert.ok(dock.top > 680);
  assert.equal(dock.height, 62);
  assert.equal(dock.dockBarOpacity, 1);
  assert.equal(dock.heroBarOpacity, 0);

  // Hero sits compactly near top with hero bar visible
  assert.ok(hero.top >= 66 && hero.top <= 120);
  assert.equal(hero.height, 82);
  assert.equal(hero.heroBarOpacity, 1);
  assert.equal(hero.dockBarOpacity, 0);

  // Midpoints interpolate strictly monotonically between anchors
  assert.ok(midDown.height > dock.height && midDown.height < full.height);
  assert.ok(midUp.height > hero.height && midUp.height < full.height);
  assert.ok(midUp.top > full.top && midUp.top < hero.top);
});

test('resolveMorphTarget honors both position thresholds and fast flicks', () => {
  assert.equal(resolveMorphTarget('dock', -0.95, 1.4), 'fullscreen');
  assert.equal(resolveMorphTarget('dock', -0.92, 0.1), 'dock');
  assert.equal(resolveMorphTarget('dock', -0.78, 0), 'fullscreen');

  assert.equal(resolveMorphTarget('fullscreen', 0.25, 0), 'hero');
  assert.equal(resolveMorphTarget('fullscreen', 0.08, 1.2), 'hero');
  assert.equal(resolveMorphTarget('fullscreen', -0.25, 0), 'dock');
  assert.equal(resolveMorphTarget('fullscreen', -0.08, -1.2), 'dock');
  assert.equal(resolveMorphTarget('fullscreen', 0.05, 0.1), 'fullscreen');

  assert.equal(resolveMorphTarget('hero', 0.95, -1.4), 'fullscreen');
  assert.equal(resolveMorphTarget('hero', 0.92, 0), 'hero');
  assert.equal(resolveMorphTarget('hero', 0.78, 0), 'fullscreen');
});
