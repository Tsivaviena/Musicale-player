import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEnergyEnvelopeFromBuffer,
  computeKaraokeWordFills,
  computeWordProgress,
  detectTrackLanguage,
  findActiveLyricIndex,
  formatLrc,
  generateOfflineLyrics,
  parseLrc,
  splitLyricTokens,
} from './lyricsEngine';

test('parseLrc parses standard timestamps and sorts out-of-order lines', () => {
  const raw = `[ti:Test Song]
[00:12.50]Deuxième ligne
[00:04.25]Première ligne
[01:02.100][01:30.00]Refrain répété`;

  const parsed = parseLrc(raw);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].time, 4.25);
  assert.equal(parsed[0].text, 'Première ligne');
  assert.equal(parsed[1].time, 12.5);
  assert.equal(parsed[2].time, 62.1);
  assert.equal(parsed[3].time, 90);
});

test('formatLrc round-trips parsed lyric lines cleanly', () => {
  const lines = [
    { time: 0, text: 'Début calme' },
    { time: 65.42, text: 'Suite en douceur' },
  ];
  const formatted = formatLrc(lines);
  assert.match(formatted, /\[00:00\.00\] Début calme/);
  assert.match(formatted, /\[01:05\.42\] Suite en douceur/);
  assert.equal(parseLrc(formatted).length, 2);
});

test('findActiveLyricIndex locates current active lyric via binary search', () => {
  const lines = [
    { time: 0, text: 'A' },
    { time: 10, text: 'B' },
    { time: 22, text: 'C' },
    { time: 40, text: 'D' },
  ];
  assert.equal(findActiveLyricIndex(lines, 0), 0);
  assert.equal(findActiveLyricIndex(lines, 9.5), 0);
  assert.equal(findActiveLyricIndex(lines, 10), 1);
  assert.equal(findActiveLyricIndex(lines, 25), 2);
  assert.equal(findActiveLyricIndex(lines, 99), 3);
  assert.equal(findActiveLyricIndex([], 5), -1);
});

test('computeWordProgress computes smooth word cursor inside line span', () => {
  const current = { time: 10, text: 'un deux trois quatre' };
  const next = { time: 18, text: 'suivant' };
  const mid = computeWordProgress(current, next, 14, 120);
  assert.equal(mid.words.length, 4);
  assert.equal(mid.lineProgress, 0.5);
  assert.equal(mid.activeWordIndex, 2);
});

test('detectTrackLanguage and splitLyricTokens handle multilingual tracks', () => {
  assert.equal(detectTrackLanguage({ title: '夜に駆ける', artist: 'YOASOBI', album: '', genre: '' }), 'ja');
  assert.equal(detectTrackLanguage({ title: 'Fitiavana', artist: 'Bodo', album: '', genre: '' }), 'mg');
  assert.equal(detectTrackLanguage({ title: 'Night Rain', artist: 'Blue', album: '', genre: '' }), 'en');
  assert.equal(splitLyricTokens('夜に駆ける').length, 5);
});

test('generateOfflineLyrics produces structured non-repeating song lyrics aligned to BPM', () => {
  const generated = generateOfflineLyrics(
    {
      title: 'Atelier Gris',
      artist: 'Sora Benali',
      album: 'Lumière',
      genre: 'Acoustique',
      duration: 188,
      bpm: 82,
      mood: 'doux',
    },
    computeEnergyEnvelopeFromBuffer(new Float32Array([0.1, 0.4, 0.9, 0.5, 0.2]), 16)
  );
  assert.ok(generated.length >= 10);
  assert.equal(generated[0].section, 'Intro');
  assert.equal(generated[generated.length - 1].section, 'Outro');
  assert.ok(generated.some((l) => l.text.includes('Atelier Gris')));
  for (let i = 1; i < generated.length; i++) {
    assert.ok(generated[i].time > generated[i - 1].time);
  }
});

test('computeKaraokeWordFills computes continuous weighted sweep ratios per token', () => {
  const line = { time: 10, text: 'Bonjour tout le monde' };
  const next = { time: 20, text: 'Suite' };

  const before = computeKaraokeWordFills(line, next, 9.5, 120);
  assert.equal(before.words.length, 4);
  assert.ok(before.fills.every((f) => f === 0));
  assert.equal(before.activeWordIndex, -1);

  const mid = computeKaraokeWordFills(line, next, 14.6, 120);
  assert.equal(mid.fills[0], 1);
  assert.ok(mid.fills[1] > 0 && mid.fills[2] < 1);
  assert.ok(mid.fills[3] <= 0.2);

  const after = computeKaraokeWordFills(line, next, 20, 120);
  assert.ok(after.fills.every((f) => f === 1));
  assert.equal(after.activeWordIndex, 3);

  const cjk = computeKaraokeWordFills({ time: 0, text: '夜に駆ける' }, { time: 5, text: '次' }, 2.3, 60);
  assert.equal(cjk.words.length, 5);
  assert.ok(cjk.fills[0] === 1 && cjk.fills[4] < 1);
});
