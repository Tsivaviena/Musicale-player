import test from 'node:test';
import assert from 'node:assert/strict';
import type { Playlist, Track } from '../types/music';
import {
  formatPlaylistCount,
  getHomeCardLabel,
  getHomeRecentTracks,
  pickShuffleTrack,
  selectHomeSpotlightCards,
} from './homeLayout';

function makeTrack(id: string, lastPlayedAt: number, artworkUrl: string | null): Track {
  return {
    id,
    title: `Track ${id}`,
    artist: 'Artist',
    album: 'Album',
    year: 2026,
    genre: 'Ambient',
    mood: 'calme',
    bpm: 80,
    duration: 180,
    artworkUrl,
    fallbackHue: 200,
    audioUrl: undefined,
    fileName: `${id}.mp3`,
    isLocalImport: false,
    favorite: false,
    playCount: 1,
    lastPlayedAt,
    addedAt: 1,
    energyEnvelope: [],
  };
}

function makePlaylist(
  id: string,
  name: string,
  trackIds: string[],
  coverUrl: string | null
): Playlist {
  return {
    id,
    name,
    description: name,
    trackIds,
    isSmart: true,
    createdAt: 1,
    updatedAt: 1,
    coverUrl,
  };
}

test('selectHomeSpotlightCards puts populated preferred playlists first and deduplicates artwork', () => {
  const tracks = [
    makeTrack('t1', 100, 'cover-a'),
    makeTrack('t2', 200, 'cover-b'),
    makeTrack('t3', 300, 'cover-c'),
    makeTrack('t4', 400, 'cover-d'),
  ];
  const playlists = [
    makePlaylist('smart-favorites', 'Favoris', [], null),
    makePlaylist('smart-energy', 'Élan doux', ['t1'], 'cover-a'),
    makePlaylist('smart-night', 'Nuit calme', ['t1', 't2'], 'cover-a'),
    makePlaylist('smart-recents', 'Écoutés récemment', ['t3'], 'cover-a'),
    makePlaylist('smart-discovery', 'À redécouvrir', ['t4'], 'cover-d'),
  ];

  const picked = selectHomeSpotlightCards(playlists, tracks, 4);
  assert.equal(picked.length, 4);
  assert.deepEqual(
    picked.map((p) => p.id),
    ['smart-recents', 'smart-night', 'smart-discovery', 'smart-energy']
  );
  const uniqueCovers = new Set(picked.map((p) => p.coverUrl));
  assert.equal(uniqueCovers.size, 4);
});

test('getHomeRecentTracks sorts descending and caps at limit', () => {
  const tracks = [
    makeTrack('t1', 10, null),
    makeTrack('t2', 50, null),
    makeTrack('t3', 30, null),
    makeTrack('t4', 20, null),
  ];
  const recents = getHomeRecentTracks(tracks, 2);
  assert.deepEqual(
    recents.map((t) => t.id),
    ['t2', 't3']
  );
});

test('pickShuffleTrack avoids repeating current track when alternatives exist', () => {
  const tracks = [makeTrack('t1', 1, null), makeTrack('t2', 2, null)];
  assert.equal(pickShuffleTrack(tracks, 't1', () => 0)?.id, 't2');
  assert.equal(pickShuffleTrack(tracks, 't2', () => 0.9)?.id, 't1');
  assert.equal(pickShuffleTrack([tracks[0]], 't1', () => 0)?.id, 't1');
  assert.equal(pickShuffleTrack([], null)?.id ?? null, null);
});

test('formatPlaylistCount handles singular and plural cleanly', () => {
  assert.equal(formatPlaylistCount(0), '0 titre');
  assert.equal(formatPlaylistCount(1), '1 titre');
  assert.equal(formatPlaylistCount(12), '12 titres');
});

test('getHomeCardLabel keeps mobile spotlight titles concise', () => {
  assert.equal(getHomeCardLabel({ id: 'smart-recents', name: 'Écoutés récemment' }), 'Récents');
  assert.equal(getHomeCardLabel({ id: 'smart-night', name: 'Nuit calme' }), 'Nuit calme');
});
