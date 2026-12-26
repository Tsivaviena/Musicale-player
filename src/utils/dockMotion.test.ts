import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExtraCategoryCards,
  computeDropletKeyframes,
  MINI_PLAYER_HIDE_DELAY_MS,
  resolveTabSwipe,
  shouldShowMiniPlayer,
} from './dockMotion';
import type { Playlist, Track } from '../types/music';

test('computeDropletKeyframes stretches more for longer dock jumps', () => {
  const stay = computeDropletKeyframes(1, 1);
  assert.equal(stay.scaleX[0], 1);
  assert.equal(stay.scaleX.length, 2);

  const adjacent = computeDropletKeyframes(0, 1);
  const far = computeDropletKeyframes(0, 3);
  assert.ok(far.scaleX[1] > adjacent.scaleX[1], 'Further jump should stretch wider');
  assert.ok(far.scaleY[1] < adjacent.scaleY[1], 'Further jump should squish slightly more');
  assert.ok(far.durationSec > adjacent.durationSec);
});

test('resolveTabSwipe switches cleanly left/right and ignores vertical or edge swipes', () => {
  assert.equal(resolveTabSwipe('home', -120, 10), 'library');
  assert.equal(resolveTabSwipe('library', 120, 8), 'home');
  assert.equal(resolveTabSwipe('library', -50, 5, -500), 'playlists');

  // Vertical scroll ignored
  assert.equal(resolveTabSwipe('home', -100, 120), null);
  // Short accidental tap ignored
  assert.equal(resolveTabSwipe('home', -20, 2), null);
  // Edges do not wrap
  assert.equal(resolveTabSwipe('home', 140, 0), null);
  assert.equal(resolveTabSwipe('settings', -140, 0), null);
});

test('shouldShowMiniPlayer enforces hidden start, active play, and 10s pause grace period', () => {
  assert.equal(MINI_PLAYER_HIDE_DELAY_MS, 10_000);
  // Never launched -> hidden
  assert.equal(shouldShowMiniPlayer(false, false, null, 1000), false);
  // Playing -> visible
  assert.equal(shouldShowMiniPlayer(true, true, null, 5000), true);
  // Paused 5s ago -> still visible
  assert.equal(shouldShowMiniPlayer(true, false, 10_000, 15_000), true);
  // Paused 9.9s ago -> still visible
  assert.equal(shouldShowMiniPlayer(true, false, 10_000, 19_900), true);
  // Paused 10s ago -> hidden
  assert.equal(shouldShowMiniPlayer(true, false, 10_000, 20_000), false);
});

test('buildExtraCategoryCards derives Playlists, Artistes, Genres, and Albums from data', () => {
  const tracks: Track[] = [
    {
      id: '1',
      title: 'A',
      artist: 'Lina',
      album: 'Dunes',
      year: 2025,
      genre: 'Ambient',
      mood: 'calme',
      bpm: 82,
      duration: 180,
      artworkUrl: null,
      fallbackHue: 40,
      favorite: false,
      playCount: 1,
      lastPlayedAt: 1,
      addedAt: 1,
    },
    {
      id: '2',
      title: 'B',
      artist: 'Lina',
      album: 'Dunes',
      year: 2025,
      genre: 'Ambient',
      mood: 'doux',
      bpm: 86,
      duration: 190,
      artworkUrl: null,
      fallbackHue: 45,
      favorite: false,
      playCount: 2,
      lastPlayedAt: 2,
      addedAt: 2,
    },
  ];
  const playlists: Playlist[] = [
    {
      id: 'pl1',
      name: 'Favoris',
      description: 'Test',
      trackIds: ['1'],
      isSmart: true,
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const cards = buildExtraCategoryCards(tracks, playlists);
  const kinds = cards.map((c) => c.kind);
  assert.deepEqual(kinds, ['playlist', 'artist', 'genre', 'album']);
  assert.equal(cards[1].query, 'Lina');
  assert.equal(cards[2].query, 'Ambient');
  assert.equal(cards[3].query, 'Dunes');
});
