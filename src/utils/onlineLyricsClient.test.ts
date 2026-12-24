import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultSearchQuery,
  buildGoogleLyricsUrl,
  buildSearchQueries,
  cleanQueryText,
  parseArtistTitleFromText,
  pickBestLrcLibCandidate,
} from './onlineLyricsClient';

test('cleanQueryText strips noisy audio extensions and YouTube tags while preserving Unicode', () => {
  assert.equal(
    cleanQueryText('01 - Stromae_Papaoutai (Official Video).mp3'),
    'Stromae Papaoutai'
  );
  assert.equal(cleanQueryText('夜に駆ける [Lyric Video].flac'), '夜に駆ける');
  assert.equal(cleanQueryText('Malagasy_Hira (Live Version)'), 'Malagasy Hira');
  assert.equal(cleanQueryText('Daft Punk - Instant Crush [dQw4w9WgXcQ] | Official Video.mp3'), 'Daft Punk - Instant Crush');
});

test('parseArtistTitleFromText splits artist and title from filename', () => {
  assert.deepEqual(parseArtistTitleFromText('02 - Stromae - Tous les mêmes (Official Video).mp3'), {
    artist: 'Stromae',
    title: 'Tous les mêmes',
  });
});

test('buildSearchQueries leverages filename and manual query override', () => {
  const withArtist = buildSearchQueries('Formidable (Audio)', 'Stromae');
  assert.equal(withArtist[0], 'Stromae Formidable');
  assert.ok(withArtist.includes('Formidable'));

  const fromFile = buildSearchQueries('Track01', 'Artiste inconnu', 'Sia - Chandelier [Official Video].mp3');
  assert.ok(fromFile.includes('Sia Chandelier'));
  assert.ok(fromFile.includes('Chandelier'));
  assert.ok(!fromFile.some((q) => q.toLowerCase().includes('inconnu')));

  const manual = buildSearchQueries('Bad Tag', 'Unknown', undefined, 'Daft Punk - Instant Crush');
  assert.equal(manual[0], 'Daft Punk - Instant Crush');
  assert.ok(manual.includes('Instant Crush'));
});

test('buildDefaultSearchQuery and buildGoogleLyricsUrl produce clean query strings', () => {
  assert.equal(
    buildDefaultSearchQuery('Track 01', 'Artiste inconnu', '01 - Maitre Gims - Bella.mp3'),
    'Maitre Gims - Bella'
  );
  assert.equal(
    buildDefaultSearchQuery('', 'Artiste inconnu', '01 - Maitre Gims - Bella.mp3'),
    'Maitre Gims - Bella'
  );
  const url = buildGoogleLyricsUrl('Instant Crush', 'Daft Punk');
  assert.ok(url.startsWith('https://www.google.com/search?q='));
  assert.ok(url.includes('Instant'));
  assert.ok(url.includes('paroles'));
});

test('pickBestLrcLibCandidate prefers synced match and rejects completely unrelated songs', () => {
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

  const unrelated = pickBestLrcLibCandidate(
    [
      {
        trackName: 'Totally Different Track',
        artistName: 'Random Band',
        duration: 420,
        syncedLyrics: '[00:01.00] nope',
      },
    ],
    'Misaotra Anao',
    'Bodo',
    205
  );
  assert.equal(unrelated, null);
});
