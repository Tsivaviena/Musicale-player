import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePairTransforms,
  PAGE_TRANSITION_DURATION_S,
  resolveChoreography,
} from './pageChoreography';

test('resolveChoreography uses unified smooth horizontal glide-slide across every tab pair', () => {
  assert.equal(resolveChoreography('home', 'library'), 'glide-slide');
  assert.equal(resolveChoreography('library', 'home'), 'glide-slide');
  assert.equal(resolveChoreography('library', 'playlists'), 'glide-slide');
  assert.equal(resolveChoreography('playlists', 'settings'), 'glide-slide');
  assert.equal(resolveChoreography('home', 'settings'), 'glide-slide');
  assert.equal(resolveChoreography('settings', 'home'), 'glide-slide');
});

test('page transition duration is calm and balanced', () => {
  assert.ok(PAGE_TRANSITION_DURATION_S >= 0.65 && PAGE_TRANSITION_DURATION_S <= 0.9);
});

test('home to settings glides smoothly left-to-right with zero vertical jump', () => {
  const start = computePairTransforms(0, 'home', 'settings');
  assert.equal(start.outgoing.xPct, 0);
  assert.equal(start.outgoing.yPx, 0);
  assert.equal(start.outgoing.scale, 1);
  assert.ok(start.incoming.xPct > 85);
  assert.equal(start.incoming.yPx, 0);

  const mid = computePairTransforms(0.5, 'home', 'settings');
  assert.ok(mid.outgoing.xPct < 0 && mid.outgoing.xPct > -30);
  assert.ok(mid.incoming.xPct > 0 && mid.incoming.xPct < start.incoming.xPct);
  assert.ok(mid.incoming.scale > 0.97 && mid.incoming.scale < 1);

  const end = computePairTransforms(1.08, 'home', 'settings');
  assert.equal(end.incoming.xPct, 0);
  assert.equal(end.incoming.scale, 1);
  assert.equal(end.incoming.opacity, 1);
  assert.equal(end.outgoing.opacity, 0);
});

test('settings to home mirrors horizontal scroll direction cleanly', () => {
  const start = computePairTransforms(0, 'settings', 'home');
  assert.ok(start.incoming.xPct < -85);
  assert.equal(start.incoming.yPx, 0);
  assert.equal(start.outgoing.scale, 1);

  const end = computePairTransforms(1, 'settings', 'home');
  assert.ok(end.outgoing.xPct > 0);
  assert.equal(end.incoming.xPct, 0);
  assert.equal(end.incoming.scale, 1);
  assert.equal(end.outgoing.yPx, 0);
});
