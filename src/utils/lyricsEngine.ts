import type { LyricLine, Track, TrackMood } from '../types/music';
import { composeSmartOfflineLyrics } from './offlineLyricModel';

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

const CJK_CHAR_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

export function splitLyricTokens(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.includes(' ')) {
    return trimmed.split(/\s+/).filter(Boolean);
  }
  if (CJK_CHAR_REGEX.test(trimmed)) {
    return [...trimmed].filter((ch) => ch.trim().length > 0);
  }
  return [trimmed];
}

export function computeWordProgress(
  line: LyricLine,
  nextLine: LyricLine | undefined,
  currentTime: number,
  trackDuration: number
): { words: string[]; activeWordIndex: number; lineProgress: number } {
  const words = splitLyricTokens(line.text);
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

/**
 * Computes continuous 0..1 karaoke sweep fill ratio for every token in a lyric line.
 * Weights timing slightly by word length so longer words fill naturally like Apple Music / NetEase karaoke.
 */
export function computeKaraokeWordFills(
  line: LyricLine,
  nextLine: LyricLine | undefined,
  effectiveTime: number,
  trackDuration: number
): { words: string[]; fills: number[]; lineProgress: number; activeWordIndex: number } {
  const words = splitLyricTokens(line.text);
  if (words.length === 0) {
    return { words: [], fills: [], lineProgress: 0, activeWordIndex: -1 };
  }

  const naturalEnd = nextLine
    ? Math.max(line.time + 1.2, nextLine.time)
    : Math.max(line.time + 4.0, trackDuration);
  const span = Math.max(1.0, naturalEnd - line.time);
  // Keep singing window slightly tighter than total gap so the last word completes cleanly before next line
  const singSpan = Math.min(span, Math.max(0.9, span * 0.92));
  const rawProgress = (effectiveTime - line.time) / singSpan;
  const lineProgress = Math.max(0, Math.min(1, rawProgress));

  const weights = words.map((w) => Math.max(1, Math.min(10, w.length + 0.5)));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  let acc = 0;
  let activeWordIndex = -1;
  const fills = weights.map((w, idx) => {
    const start = acc / totalWeight;
    acc += w;
    const end = acc / totalWeight;
    const ratio = (lineProgress - start) / Math.max(0.0001, end - start);
    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped > 0 && clamped < 1) {
      activeWordIndex = idx;
    }
    return Number(clamped.toFixed(4));
  });

  if (effectiveTime >= line.time && activeWordIndex === -1) {
    activeWordIndex = lineProgress >= 1 ? words.length - 1 : 0;
  }

  return { words, fills, lineProgress, activeWordIndex };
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

export type TrackLanguage = 'fr' | 'en' | 'es' | 'mg' | 'ja' | 'ko' | 'zh' | 'ar' | 'ru';

/**
 * Detects the likely language/script of any song from its metadata (offline, zero network).
 */
export function detectTrackLanguage(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'genre'>
): TrackLanguage {
  const sample = `${track.title} ${track.artist} ${track.album}`.trim();

  if (/[\u3040-\u30ff]/.test(sample)) return 'ja';
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(sample)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(sample)) return 'zh';
  if (/[\u0600-\u06ff]/.test(sample)) return 'ar';
  if (/[\u0400-\u04ff]/.test(sample)) return 'ru';

  const lower = sample.toLowerCase();
  if (/\b(anao|ianao|izy|ny|sy|tsy|fotsiny|fitiavana|aloha|malagasy|tiana|foiko|alina|masoandro|hira|manina)\b/.test(lower)) {
    return 'mg';
  }
  if (/\b(el|la|los|las|corazon|corazón|noche|amor|vida|contigo|siempre|todo|quiero|pero|para|esta|aquí)\b/.test(lower)) {
    return 'es';
  }
  if (/\b(the|you|your|my|love|night|heart|light|away|dream|time|feel|home|stay|rain|sky|with|into|for|and|blue)\b/.test(lower)) {
    return 'en';
  }
  return 'fr';
}

const MULTILINGUAL_CUES: Record<
  Exclude<TrackLanguage, 'fr'>,
  {
    sections: { intro: string; verse: string; chorus: string; bridge: string; outro: string };
    intro: string[];
    verse: string[];
    chorus: string[];
    bridge: string[];
    outro: string[];
  }
> = {
  en: {
    sections: { intro: 'Intro', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', outro: 'Outro' },
    intro: ['Soft light settles into the melody', 'Opening notes drift into calm space'],
    verse: ['Every beat moves steady and clear', 'Let the rhythm guide the quiet moment', 'Warm tones unfold bar after bar', 'Simple motion holds the atmosphere'],
    chorus: ['Stay inside the pulse of the song', 'Feel the melody carry through', 'Nothing rushes this open moment', 'Let the music breathe gently here'],
    bridge: ['A quieter turn softens the sound', 'Spaces widen before the return'],
    outro: ['The final chord fades gently away'],
  },
  es: {
    sections: { intro: 'Intro', verse: 'Verso', chorus: 'Estribillo', bridge: 'Puente', outro: 'Final' },
    intro: ['La melodía se abre en calma', 'Primeros acordes llenan el aire'],
    verse: ['Cada pulso avanza con serenidad', 'El ritmo dibuja un momento tranquilo', 'Las notas fluyen sin prisa', 'Todo encuentra su equilibrio suave'],
    chorus: ['Deja que la cadencia te lleve', 'La luz suave acompaña la canción', 'Nada apura este instante claro', 'Respira al paso de la música'],
    bridge: ['Un silencio breve cambia el color', 'La calma regresa antes del cierre'],
    outro: ['El último acorde se apaga despacio'],
  },
  mg: {
    sections: { intro: 'Fidirana', verse: 'Andininy', chorus: 'Fiverenana', bridge: 'Tetezana', outro: 'Famaranana' },
    intro: ['Manomboka moramora ny feon-kira', 'Misokatra malefaka ny fotoana'],
    verse: ['Mandeha milamina ny gadona', 'Mitondra fiadanana ny feo tsirairay', 'Tsy misy maika eto amin’ny hira', 'Mifampitohy moramora ny naoty'],
    chorus: ['Araho ny gadona malefaky ny hira', 'Avelao ny feo hitondra hafanana', 'Mazava sy milamina izao fotoana izao', 'Henoy am-pitoniana ny feon-kira'],
    bridge: ['Miala kely ny feo dia miverina indray', 'Misy fahanginana mamy eo anelanelany'],
    outro: ['Mifarana moramora ny feo farany'],
  },
  ja: {
    sections: { intro: 'イントロ', verse: 'ヴァース', chorus: 'サビ', bridge: 'ブリッジ', outro: 'アウトロ' },
    intro: ['柔らかな音が静かに広がる', '始まりの響きが空間を満たす'],
    verse: ['一定のテンポが心を整える', '一つひとつの音が穏やかに重なる', '焦らずに流れに身を委ねて', '静かな余韻が続いていく'],
    chorus: ['リズムに寄り添いながら進んで', '澄んだ響きが今を包む', '無理のない速さで息を整えて', 'このメロディのまま漂って'],
    bridge: ['少しだけ音数が落ち着いていく', '次の展開へ穏やかにつながる'],
    outro: ['最後の音がそっと消えていく'],
  },
  ko: {
    sections: { intro: '인트로', verse: '벌스', chorus: '후렴', bridge: '브리지', outro: '아웃트로' },
    intro: ['부드러운 선율이 조용히 열립니다', '첫 음이 차분하게 번져갑니다'],
    verse: ['일정한 리듬이 마음을 다독여요', '음 하나하나가 편안하게 이어져요', '서두르지 않고 흐름을 따라가요', '잔잔한 분위기가 계속 이어져요'],
    chorus: ['노래의 박자에 자연스럽게 맡겨요', '맑은 울림이 이 순간을 채워요', '편안한 속도로 호흡을 맞춰요', '선율과 함께 천천히 걸어가요'],
    bridge: ['잠시 소리가 고요하게 가라앉아요', '다시 돌아오기 전 숨을 고릅니다'],
    outro: ['마지막 화음이 부드럽게 사라져요'],
  },
  zh: {
    sections: { intro: '前奏', verse: '主歌', chorus: '副歌', bridge: '过渡', outro: '尾奏' },
    intro: ['柔和的旋律缓缓展开', '开篇的音符静静流淌'],
    verse: ['稳健的节奏带来宁静', '每一个音色都自然衔接', '不必匆忙随旋律前行', '安静的氛围慢慢铺开'],
    chorus: ['跟随音乐轻柔的律动', '清澈的旋律填满此刻', '保持放松与节奏同行', '让声音自然地呼吸'],
    bridge: ['节奏放缓留下片刻留白', '在静谧中等待再次响起'],
    outro: ['最后的和弦轻轻落幕'],
  },
  ar: {
    sections: { intro: 'مقدمة', verse: 'مقطع', chorus: 'لازمة', bridge: 'جسر', outro: 'خاتمة' },
    intro: ['تبدأ الألحان بهدوء وصفاء', 'تتسلل النغمات الأولى بلطف'],
    verse: ['يسير الإيقاع بخطى متزنة', 'كل نغمة تجد مكانها بسلاسة', 'لحظة هادئة بعيدا عن الضجيج', 'تنساب الأصوات دون استعجال'],
    chorus: ['دع الإيقاع يحمل هذه اللحظة', 'استمع إلى صفاء اللحن الهادئ', 'لا شيء يقطع هدوء الموسيقى', 'تنفس مع نبض الأغنية'],
    bridge: ['استراحة قصيرة تلين الصوت', 'قبل أن تعود النغمة من جديد'],
    outro: ['يخفت الوتر الأخير بهدوء'],
  },
  ru: {
    sections: { intro: 'Вступление', verse: 'Куплет', chorus: 'Припев', bridge: 'Бридж', outro: 'Финал' },
    intro: ['Мягкие звуки открывают мелодию', 'Первые ноты наполняют тишину'],
    verse: ['Ровный ритм звучит спокойно и чисто', 'Каждая нота ложится без усилий', 'Время течёт мягко вместе со звуком', 'Ничто не нарушает спокойный поток'],
    chorus: ['Следуй за плавным пульсом песни', 'Позволь мелодии нести этот миг', 'Здесь нет спешки только музыка', 'Дыши в такт мягкому звучанию'],
    bridge: ['Тихая пауза меняет настроение', 'Пространство звучит чуть глубже'],
    outro: ['Последний аккорд медленно стихает'],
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

function seededPick<T>(arr: readonly T[], seed: number, offset: number): T {
  const idx = Math.abs(Math.imul(seed ^ (offset * 2654435761), 1597334677)) % arr.length;
  return arr[idx];
}

function buildUniquePool(primary: readonly string[], extra: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...primary, ...extra]) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

const FR_EXTRA_VERSE = [
  'Les voix lointaines s’éloignent du tumulte',
  'Un fil discret relie le son à la mémoire',
  'Les secondes s’étirent en lignes régulières',
  'La pièce entière retient son équilibre',
  'Chaque mesure dessine un nouveau paysage',
  'Le silence répond à la cadence du cœur',
  'Rien ne déborde quand tout devient limpide',
  'Les pensées posent leurs bagages pour un moment',
];

const FR_EXTRA_CHORUS = [
  'Suis le mouvement jusqu’au dernier souffle',
  'Cette mélodie éclaire ce qui reste calme',
  'Garde cette clarté comme un repère sûr',
  'On avance ensemble au pas du tempo',
];

const FR_PRECHORUS = [
  'Et tout doucement l’air se met à vibrer',
  'Un frisson discret annonce le refrain',
  'La tension légère s’ouvre vers le haut',
  'Tout se rassemble avant la prochaine mesure',
];

/**
 * Offline embedded lyric composer:
 * Detects the track's language/script automatically and composes original,
 * non-repeating structured lyrics (Intro, Verse 1, Pre-chorus, Chorus, Verse 2,
 * Bridge, Chorus, Outro) aligned to BPM bars and optional audio energy envelope.
 * Runs 100% offline with zero network calls.
 * (Honest note: creates original lyrics; does not transcribe sung audio.)
 */
export function generateOfflineLyrics(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'genre' | 'duration' | 'bpm' | 'mood'>,
  energyEnvelope?: number[],
  variationSeed = 0
): LyricLine[] {
  const bpm = Math.max(56, Math.min(180, track.bpm || 84));
  const duration = Math.max(30, track.duration || 180);
  const secondsPerBar = (60 / bpm) * 4;
  const barsPerLine = bpm >= 108 ? 4 : bpm >= 86 ? 3 : 2;
  const baseInterval = Math.max(5.5, Math.min(12.5, secondsPerBar * barsPerLine));

  const lang = detectTrackLanguage(track);

  // Use our embedded rhyming semantic composition model for supported Latin/Malagasy languages
  const smartLines = composeSmartOfflineLyrics(track, lang, energyEnvelope, variationSeed);
  if (smartLines && smartLines.length > 0) {
    return smartLines;
  }

  const frLexicon = MOOD_LEXICON[track.mood] ?? MOOD_LEXICON.calme;
  const localized = lang === 'fr' ? null : MULTILINGUAL_CUES[lang];
  const sections = localized
    ? localized.sections
    : { intro: 'Intro', verse: 'Couplet', chorus: 'Refrain', bridge: 'Pont', outro: 'Outro' };

  const cleanTitle = track.title
    .replace(/\.(mp3|flac|wav|m4a|ogg)$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();
  const shortTitle = cleanTitle.length > 0 && cleanTitle.length <= 32 ? cleanTitle : '';
  const seed = hashSeed(`${cleanTitle}:${track.artist}:${track.genre}:${track.mood}:${Math.round(duration)}`);

  const introPool = localized ? localized.intro : frLexicon.intro;
  const versePool = localized
    ? [...localized.verse, ...localized.bridge]
    : buildUniquePool(frLexicon.verse, FR_EXTRA_VERSE);
  const preChorusPool = localized ? localized.intro : FR_PRECHORUS;
  const chorusPool = localized
    ? localized.chorus
    : buildUniquePool(frLexicon.chorus, FR_EXTRA_CHORUS);
  const bridgePool = localized ? localized.bridge : frLexicon.bridge;
  const outroPool = localized ? localized.outro : frLexicon.outro;

  // Build deterministic 2-line chorus hook so repeated choruses feel like a real song
  const chorusHook1 = seededPick(chorusPool, seed, 11);
  const chorusHook2 =
    chorusPool.find((l) => l !== chorusHook1) ?? seededPick(chorusPool, seed, 17);

  const usedVerses = new Set<string>();
  const takeFresh = (pool: readonly string[], offset: number): string => {
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[(Math.abs(seed + offset + i * 3)) % pool.length];
      if (!usedVerses.has(candidate)) {
        usedVerses.add(candidate);
        return candidate;
      }
    }
    return seededPick(pool, seed, offset);
  };

  // Canonical song blueprint scaled to track duration
  type Block = { section?: string; text: string };
  const blueprint: Block[] = [
    { section: sections.intro, text: seededPick(introPool, seed, 1) },
    ...(shortTitle && lang === 'fr'
      ? [{ text: `Sous le nom de « ${shortTitle} », la mélodie commence` }]
      : shortTitle && lang === 'en'
      ? [{ text: `Inside "${shortTitle}", the first pulse unfolds` }]
      : shortTitle && lang === 'mg'
      ? [{ text: `Anatin’ny « ${shortTitle} », manomboka ny feon-kira` }]
      : shortTitle && lang === 'es'
      ? [{ text: `En « ${shortTitle} », se abre la primera nota` }]
      : []),
    { section: `${sections.verse} 1`, text: takeFresh(versePool, 2) },
    { text: takeFresh(versePool, 5) },
    { text: takeFresh(versePool, 8) },
    { text: seededPick(preChorusPool, seed, 13) },
    { section: sections.chorus, text: chorusHook1 },
    { text: chorusHook2 },
    { text: seededPick(chorusPool.filter((l) => l !== chorusHook1 && l !== chorusHook2).length ? chorusPool.filter((l) => l !== chorusHook1 && l !== chorusHook2) : chorusPool, seed, 19) },
    { section: `${sections.verse} 2`, text: takeFresh(versePool, 23) },
    { text: takeFresh(versePool, 27) },
    { text: takeFresh(versePool, 31) },
    { section: sections.bridge, text: seededPick(bridgePool, seed, 37) },
    { text: bridgePool.find((l) => l !== seededPick(bridgePool, seed, 37)) ?? seededPick(introPool, seed, 41) },
    { section: sections.chorus, text: chorusHook1 },
    { text: chorusHook2 },
    { section: sections.outro, text: seededPick(outroPool, seed, 47) },
  ];

  // Fit line count cleanly to the track's actual length
  const idealCount = Math.max(6, Math.min(blueprint.length, Math.round((duration - 8) / baseInterval)));
  const selected =
    idealCount >= blueprint.length
      ? blueprint
      : [
          ...blueprint.slice(0, Math.max(2, idealCount - 1)),
          blueprint[blueprint.length - 1],
        ];

  const lines: LyricLine[] = [];
  const totalPlayable = Math.max(20, duration - 8);
  const stepWeights = selected.map((_, idx) => {
    const progress = idx / Math.max(1, selected.length - 1);
    const envIdx = energyEnvelope?.length
      ? Math.min(energyEnvelope.length - 1, Math.floor(progress * energyEnvelope.length))
      : -1;
    const localEnergy = envIdx >= 0 && energyEnvelope ? energyEnvelope[envIdx] : 0.5;
    return 1.08 - localEnergy * 0.24;
  });
  const totalWeight = stepWeights.reduce((acc, w) => acc + w, 0) || 1;

  let cursor = 0;
  for (let i = 0; i < selected.length; i++) {
    lines.push({
      time: Number(cursor.toFixed(2)),
      text: selected[i].text,
      ...(selected[i].section ? { section: selected[i].section } : {}),
    });
    cursor += (stepWeights[i] / totalWeight) * totalPlayable;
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
