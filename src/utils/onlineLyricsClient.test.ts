import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchQueries,
  cleanQueryText,
  pickBestLrcLibCandidate,
} from './onlineLyricsClient';

test('cleanQueryText strips noisy audio extensions and YouTube tags while preserving Unicode', () => {
  assert.equal(
    cleanQueryText('01 - Stromae_Papaoutai (Official Video).mp3'),
    'Stromae Papaoutai'
  );
  assert.equal(cleanQueryText('夜に駆ける [Lyric Video].flac'), '夜に駆ける');
  assert.equal(cleanQueryText('Malagasy_Hira (Live Version)'), 'Malagasy Hira');
});

test('buildSearchQueries generates prioritized queries and skips unknown artist', () => {
  const withArtist = buildSearchQueries('Formidable (Audio)', 'Stromae');
  assert.equal(withArtist[0], 'Stromae Formidable');
  assert.ok(withArtist.includes('Formidable'));

  const unknown = buildSearchQueries('Artist - Song Name.mp3', 'Artiste inconnu');
  assert.ok(unknown.includes('Song Name'));
  assert.ok(!unknown.some((q) => q.toLowerCase().includes('inconnu')));
});

test('pickBestLrcLibCandidate strongly prefers synced lyrics matching title, artist, and duration', () => {
  const best = pickBestLrcLibCandidate(
    [
      {
        trackName: 'Different Song',
        artistName: 'Someone Else',
        duration: 210,
        syncedLyrics: '[00:01.00] wrong',
      },
      {
        trackName: 'Brume du Nord',
        artistName: 'Clément Delacroix',
        duration: 215,
        plainLyrics: 'plain line',
      },
      {
        trackName: 'Brume du Nord',
        artistName: 'Clément Delacroix',
        duration: 214,
        syncedLyrics: '[00:02.00] right synced line',
      },
    ],
    'Brume du Nord',
    'Clément Delacroix',
    214
  );
  assert.equal(best?.syncedLyrics, '[00:02.00] right synced line');
});
