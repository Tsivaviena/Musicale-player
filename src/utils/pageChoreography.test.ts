import test from 'node:test';
import assert from 'node:assert/strict';
import { computePairTransforms, resolveChoreography } from './pageChoreography';

test('resolveChoreography picks distinct signature transitions for each page pair', () => {
  assert.equal(resolveChoreography('home', 'library'), 'bloom-zoom');
  assert.equal(resolveChoreography('library', 'home'), 'bloom-zoom');
  assert.equal(resolveChoreography('library', 'playlists'), 'card-rise');
  assert.equal(resolveChoreography('playlists', 'settings'), 'aperture-depth');
  assert.equal(resolveChoreography('settings', 'library'), 'silk-portal');
  assert.equal(resolveChoreography('home', 'settings'), 'silk-portal');
});

test('bloom-zoom starts Bibliothèque small and slides Accueil left with elastic overshoot', () => {
  const start = computePairTransforms(0, 'home', 'library');
  assert.equal(start.outgoing.scale, 1);
  assert.equal(start.outgoing.xPct, 0);
  assert.equal(start.incoming.scale, 0.72);
  assert.equal(start.incoming.opacity, 0);

  const mid = computePairTransforms(0.5, 'home', 'library');
  assert.ok(mid.outgoing.xPct < 0);
  assert.ok(mid.incoming.scale > 0.72 && mid.incoming.scale < 1);

  // Overshoot (>1) naturally delivers subtle elastic scale bounce while clamping opacity
  const overshoot = computePairTransforms(1.06, 'home', 'library');
  assert.ok(overshoot.incoming.scale > 1);
  assert.equal(overshoot.incoming.opacity, 1);
  assert.equal(overshoot.outgoing.opacity, 0);
});

test('card-rise elevates Playlists from below when moving forward from Bibliothèque', () => {
  const start = computePairTransforms(0, 'library', 'playlists');
  assert.ok(start.incoming.yPx > 40);
  assert.ok(start.incoming.scale < 0.9);

  const end = computePairTransforms(1, 'library', 'playlists');
  assert.equal(end.incoming.yPx, 0);
  assert.equal(end.incoming.scale, 1);
  assert.ok(end.outgoing.yPx < 0);
});

test('aperture-depth and reverse silk-portal mirror direction cleanly', () => {
  const fwd = computePairTransforms(0, 'playlists', 'settings');
  assert.ok(fwd.incoming.xPct > 0);
  assert.ok(fwd.incoming.scale < 1);

  const rev = computePairTransforms(0, 'settings', 'library');
  assert.ok(rev.incoming.xPct < 0);
  assert.equal(rev.outgoing.scale, 1);

  const revEnd = computePairTransforms(1, 'settings', 'library');
  assert.ok(revEnd.outgoing.xPct > 0);
  assert.equal(revEnd.incoming.scale, 1);
});
