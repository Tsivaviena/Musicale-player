import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeSmartOfflineLyrics,
  detectSemanticThemes,
} from './offlineLyricModel';

test('detectSemanticThemes infers relevant poetic imagery from track metadata', () => {
  const waterNight = detectSemanticThemes({
    title: 'Pluie de Nuit',
    artist: 'Noam',
    album: 'Océan Calme',
    genre: 'Ambient',
    mood: 'calme',
  });
  assert.ok(waterNight.includes('night'));
  assert.ok(waterNight.includes('water'));

  const fallback = detectSemanticThemes({
    title: 'XY-42',
    artist: 'Unknown',
    album: '',
    genre: '',
    mood: 'lumineux',
  });
  assert.ok(fallback.includes('light'));
});

test('composeSmartOfflineLyrics generates structured rhyming lyrics and supports variation seeds', () => {
  const track = {
    title: 'Brume du Nord',
    artist: 'Clément Delacroix',
    album: 'Fjord Silencieux',
    genre: 'Ambient',
    duration: 214,
    bpm: 82,
    mood: 'calme' as const,
  };

  const v0 = composeSmartOfflineLyrics(track, 'fr', [0.2, 0.4, 0.8, 0.5, 0.2], 0);
  const v1 = composeSmartOfflineLyrics(track, 'fr', [0.2, 0.4, 0.8, 0.5, 0.2], 1);

  assert.ok(v0 && v0.length >= 12);
  assert.equal(v0[0].section, 'Intro');
  assert.equal(v0[v0.length - 1].section, 'Outro');
  assert.ok(v0.some((l) => l.text.includes('Brume du Nord')));
  for (let i = 1; i < v0.length; i++) {
    assert.ok(v0[i].time > v0[i - 1].time);
  }

  // Different variation seed produces fresh lyrics
  assert.ok(v1 && v1.length >= 12);
  const joined0 = v0.map((l) => l.text).join('|');
  const joined1 = v1.map((l) => l.text).join('|');
  assert.notEqual(joined0, joined1);

  // Supports English, Spanish, Malagasy and cleanly defers CJK to fallback
  assert.ok(composeSmartOfflineLyrics({ ...track, title: 'Midnight Rain' }, 'en', undefined, 0)?.length);
  assert.ok(composeSmartOfflineLyrics({ ...track, title: 'Noche Azul' }, 'es', undefined, 0)?.length);
  assert.ok(composeSmartOfflineLyrics({ ...track, title: 'Fitiavana' }, 'mg', undefined, 0)?.length);
  assert.equal(composeSmartOfflineLyrics({ ...track, title: '夜に駆ける' }, 'ja', undefined, 0), null);
});
