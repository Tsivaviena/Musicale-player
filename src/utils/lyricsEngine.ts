import type { LyricLine, Track, TrackMood } from '../types/music';

const TIMESTAMP_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrc(raw: string): LyricLine[] {
  if (!raw || !raw.trim()) return [];
  const result: LyricLine[] = [];
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Ignore ID tags like [ti:], [ar:], [al:], [by:]
    if (/^\[(ti|ar|al|by|offset|length|re|ve):/i.test(trimmed)) continue;

    const matches = [...trimmed.matchAll(TIMESTAMP_REGEX)];
    if (matches.length === 0) continue;

    const text = trimmed.replace(TIMESTAMP_REGEX, '').trim();
    if (!text) continue;

    for (const match of matches) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const fracRaw = match[3] || '0';
      const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      const time = Math.max(0, minutes * 60 + seconds + frac);
      result.push({ time: Number(time.toFixed(2)), text });
    }
  }

  return result.sort((a, b) => a.time - b.time);
}

export function formatLrc(lines: LyricLine[]): string {
  return lines
    .map((line) => {
      const total = Math.max(0, line.time);
      const m = Math.floor(total / 60);
      const s = Math.floor(total % 60);
      const cs = Math.floor((total - Math.floor(total)) * 100);
      return `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}] ${line.text}`;
    })
    .join('\n');
}

export function findActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  if (currentTime < lines[0].time) return 0;

  let low = 0;
  let high = lines.length - 1;
  let answer = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= currentTime + 0.08) {
      answer = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return answer;
}

export function computeWordProgress(
  line: LyricLine,
  nextLine: LyricLine | undefined,
  currentTime: number,
  trackDuration: number
): { words: string[]; activeWordIndex: number; lineProgress: number } {
  const words = line.text.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return { words: [], activeWordIndex: -1, lineProgress: 0 };
  }

  const end = nextLine ? Math.max(line.time + 1.5, nextLine.time) : Math.max(line.time + 4, trackDuration);
  const span = Math.max(1.2, end - line.time);
  const rawProgress = (currentTime - line.time) / span;
  const lineProgress = Math.max(0, Math.min(1, rawProgress));
  const activeWordIndex =
    currentTime < line.time ? -1 : Math.min(words.length - 1, Math.floor(lineProgress * words.length));

  return { words, activeWordIndex, lineProgress };
}

export function computeEnergyEnvelopeFromBuffer(
  samples: Float32Array,
  buckets = 32
): number[] {
  if (!samples || samples.length === 0 || buckets <= 0) {
    return Array.from({ length: Math.max(1, buckets) }, () => 0.4);
  }

  const bucketSize = Math.max(1, Math.floor(samples.length / buckets));
  const raw: number[] = [];

  for (let i = 0; i < buckets; i++) {
    const start = i * bucketSize;
    const end = Math.min(samples.length, start + bucketSize);
    let sumSq = 0;
    let count = 0;
    // Sample with stride for fast execution on long files
    const stride = Math.max(1, Math.floor((end - start) / 256));
    for (let j = start; j < end; j += stride) {
      const s = samples[j];
      sumSq += s * s;
      count++;
    }
    raw.push(count > 0 ? Math.sqrt(sumSq / count) : 0);
  }

  const maxVal = Math.max(...raw, 0.001);
  return raw.map((v) => Number((v / maxVal).toFixed(3)));
}

const MOOD_LEXICON: Record<
  TrackMood,
  {
    intro: string[];
    verse: string[];
    chorus: string[];
    bridge: string[];
    outro: string[];
  }
> = {
  calme: {
    intro: ['La lumière douce traverse l’air immobile', 'Tout ralentit au bord du silence'],
    verse: [
      'Un souffle clair s’accorde au rythme lent',
      'Les contours s’apaisent loin du bruit',
      'Chaque note trouve sa place sans effort',
      'Le temps glisse comme une eau tranquille',
    ],
    chorus: [
      'Laisse la cadence porter cet instant',
      'Rien ne presse le jour de s’achever',
      'La sérénité reste à portée de souffle',
      'Écoute simplement le calme revenir',
    ],
    bridge: [
      'Les ombres légères dessinent le repos',
      'Un équilibre discret s’installe enfin',
    ],
    outro: ['Le dernier accord s’éteint en douceur'],
  },
  nocturne: {
    intro: ['La nuit étend son voile sur les toits', 'Une clarté pâle effleure les fenêtres'],
    verse: [
      'Les heures tardives parlent plus bas',
      'L’écho lointain s’éloigne dans le noir',
      'Chaque silence paraît plus profond',
      'La ville s’endort sous un ciel calme',
    ],
    chorus: [
      'Reste éveillé au fil de cette mélodie',
      'Sous la nuit claire les pensées s’ordonnent',
      'Aucune hâte ne traverse ce moment',
      'Le rythme doux veille jusqu’à l’aube',
    ],
    bridge: [
      'Les reflets d’argent glissent sur le sol',
      'Tout se suspend entre rêve et veille',
    ],
    outro: ['Et le silence reprend lentement place'],
  },
  lumineux: {
    intro: ['Le matin ouvre un espace tout neuf', 'La clarté monte à travers l’horizon'],
    verse: [
      'Les couleurs douces éveillent le chemin',
      'Un élan léger soulève les pensées',
      'Chaque battement éclaire le présent',
      'L’air semble plus vaste à chaque mesure',
    ],
    chorus: [
      'Avance au rythme clair de la lumière',
      'Laisse l’énergie douce guider le pas',
      'Tout s’accorde sans jamais forcer',
      'Le jour sourit dans les demi-teintes',
    ],
    bridge: [
      'L’horizon respire à perte de vue',
      'Une chaleur discrète demeure ici',
    ],
    outro: ['La lumière s’étire doucement au loin'],
  },
  concentre: {
    intro: ['Une impulsion nette ouvre le mouvement', 'Chaque mesure s’aligne avec précision'],
    verse: [
      'Le regard reste posé sur l’essentiel',
      'Les idées se placent en ligne claire',
      'Le tempo constant soutient l’attention',
      'Rien d’inutile ne vient rompre le fil',
    ],
    chorus: [
      'Reste dans le flux calme de la cadence',
      'L’esprit avance avec une aisance neuve',
      'Chaque cycle confirme l’équilibre',
      'Tout devient fluide au fil du tempo',
    ],
    bridge: [
      'Les lignes se croisent sans s’opposer',
      'La clarté s’installe au centre du son',
    ],
    outro: ['La boucle se referme en silence net'],
  },
  melancolique: {
    intro: ['Un souvenir calme traverse la pièce', 'La lumière grise garde une douceur rare'],
    verse: [
      'Les mots non dits reviennent sans fracas',
      'Les heures passées laissent un parfum fin',
      'La pluie légère accompagne la mémoire',
      'Chaque pause révèle un autre écho',
    ],
    chorus: [
      'Garde la tendresse des jours enfuis',
      'Ce qui s’éloigne éclaire encore la route',
      'La douceur survit dans chaque intervalle',
      'Le cœur écoute ce que le temps retient',
    ],
    bridge: [
      'Les fenêtres gardent la trace du soir',
      'Tout se nuance entre ombre et clarté',
    ],
    outro: ['Un dernier reflet s’efface lentement'],
  },
  doux: {
    intro: ['La lumière du matin caresse la table', 'Une chaleur simple habite la pièce'],
    verse: [
      'Les gestes calmes ouvrent la journée',
      'Un léger souffle traverse les rideaux',
      'Les sons naturels composent la trame',
      'Chaque instant garde sa vraie mesure',
    ],
    chorus: [
      'Respire au rythme doux de ce matin',
      'La simplicité suffit à remplir l’air',
      'Rien ne manque au silence qui nous entoure',
      'Tout se repose dans une paix discrète',
    ],
    bridge: [
      'Les ombres bougent à peine sur le mur',
      'La mélodie demeure légère et vraie',
    ],
    outro: ['Une dernière note s’ouvre en douceur'],
  },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Offline embedded lyric composer:
 * Aligns poetic rhythm-synced lines to the track's BPM bar structure
 * and optional decoded RMS energy envelope so lyrics breathe naturally
 * with the audio even with zero network connectivity.
 */
export function generateOfflineLyrics(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'genre' | 'duration' | 'bpm' | 'mood'>,
  energyEnvelope?: number[]
): LyricLine[] {
  const bpm = Math.max(56, Math.min(180, track.bpm || 84));
  const duration = Math.max(30, track.duration || 180);
  const secondsPerBar = (60 / bpm) * 4;
  // Phrase every 3–4 bars (~8–12 seconds)
  const barsPerLine = bpm >= 100 ? 4 : 3;
  const baseInterval = Math.max(6.5, Math.min(14, secondsPerBar * barsPerLine));

  const lexicon = MOOD_LEXICON[track.mood] ?? MOOD_LEXICON.calme;
  const seed = hashSeed(`${track.title}:${track.artist}:${track.genre}`);

  const lines: LyricLine[] = [];
  let cursor = 0;
  let step = 0;

  const totalEstimated = Math.max(6, Math.min(22, Math.floor((duration - 8) / baseInterval)));

  while (cursor < duration - 6 && step < totalEstimated) {
    const progress = cursor / duration;
    const envelopeIdx = energyEnvelope?.length
      ? Math.min(energyEnvelope.length - 1, Math.floor(progress * energyEnvelope.length))
      : -1;
    const localEnergy = envelopeIdx >= 0 && energyEnvelope ? energyEnvelope[envelopeIdx] : 0.5;

    let section: string | undefined;
    let pool: string[];

    if (step === 0) {
      section = 'Intro';
      pool = lexicon.intro;
    } else if (progress >= 0.86 || step === totalEstimated - 1) {
      section = 'Outro';
      pool = lexicon.outro;
    } else if (progress >= 0.6 && progress < 0.75 && localEnergy < 0.65) {
      if (lines[lines.length - 1]?.section !== 'Pont') section = 'Pont';
      pool = lexicon.bridge;
    } else if (localEnergy >= 0.56 || (progress >= 0.34 && progress < 0.58)) {
      if (step % 4 === 0) section = 'Refrain';
      pool = lexicon.chorus;
    } else {
      if (step === 2) section = 'Couplet';
      pool = lexicon.verse;
    }

    let text = pool[(seed + step) % pool.length];
    if (step === 1 && track.title.length <= 28) {
      text = `Comme « ${track.title} », la mélodie s’ouvre doucement`;
    }

    lines.push({
      time: Number(cursor.toFixed(2)),
      text,
      section,
    });

    // Adapt line duration slightly to local energy (higher energy = tighter phrasing)
    const energyFactor = 1.08 - localEnergy * 0.22;
    cursor += baseInterval * energyFactor;
    step++;
  }

  return lines;
}

export function normalizePlainLyrics(plainText: string, duration: number): LyricLine[] {
  const rawLines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[.*\]$/.test(l));
  if (rawLines.length === 0) return [];
  const step = Math.max(2.5, (Math.max(duration, rawLines.length * 4) - 6) / rawLines.length);
  return rawLines.map((text, index) => ({
    time: Number((index * step).toFixed(2)),
    text,
  }));
}
