import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSmartPlaylists,
  extractTrackMetaFromFilename,
  formatDuration,
  generatePromptSmartPlaylist,
  sortTracks,
} from './smartPlaylist';
import { SEED_TRACKS } from '../data/seedTracks';

test('formatDuration handles standard and edge durations', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(214), '3:34');
  assert.equal(formatDuration(-5), '0:00');
});

test('extractTrackMetaFromFilename splits Artist - Title cleanly', () => {
  assert.deepEqual(extractTrackMetaFromFilename('Maelle_Sorel - Velours_Nocturne.flac'), {
    artist: 'Maelle Sorel',
    title: 'Velours Nocturne',
  });
  assert.deepEqual(extractTrackMetaFromFilename('sketch_matin.mp3'), {
    artist: 'Fichier local',
    title: 'Sketch Matin',
  });
});

test('sortTracks orders by title, plays, and duration accurately', () => {
  const byPlaysDesc = sortTracks(SEED_TRACKS, 'plays', 'desc');
  assert.equal(byPlaysDesc[0].id, 'track-velours-nocturne');

  const byDurAsc = sortTracks(SEED_TRACKS, 'duration', 'asc');
  assert.ok(byDurAsc[0].duration <= byDurAsc[byDurAsc.length - 1].duration);

  const byTitle = sortTracks(SEED_TRACKS, 'title', 'asc');
  assert.equal(byTitle[0].title, 'Atelier Gris');
});

test('buildSmartPlaylists computes embedded dynamic collections', () => {
  const smart = buildSmartPlaylists(SEED_TRACKS);
  assert.ok(smart.length >= 5);
  const favs = smart.find((p) => p.id === 'smart-favorites');
  assert.ok(favs && favs.trackIds.length === 3);
  const night = smart.find((p) => p.id === 'smart-night');
  assert.ok(night && night.trackIds.includes('track-velours-nocturne'));
});

test('generatePromptSmartPlaylist selects relevant mood tracks offline', () => {
  const rain = generatePromptSmartPlaylist(SEED_TRACKS, 'Soirée pluie calme');
  assert.ok(rain.trackIds.includes('track-verre-pluie'));
  assert.ok(rain.trackIds.length >= 2);
});
