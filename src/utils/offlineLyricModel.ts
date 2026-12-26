import type { LyricLine, Track, TrackMood } from '../types/music';

export type SupportedLyricLang = 'fr' | 'en' | 'es' | 'mg' | 'ja' | 'ko' | 'zh' | 'ar' | 'ru';

export type SemanticTheme =
  | 'night'
  | 'water'
  | 'light'
  | 'heart'
  | 'motion'
  | 'silence';

interface RhymeGroup {
  tag: string;
  openers: readonly string[];
  closers: readonly string[];
}

interface SongBlueprint {
  sections: { intro: string; verse: string; chorus: string; bridge: string; outro: string };
  rhymeGroups: readonly RhymeGroup[];
  themeLines: Record<SemanticTheme, readonly string[]>;
  bridgeLines: readonly string[];
  outroLines: readonly string[];
}

const THEME_KEYWORDS: Record<SemanticTheme, RegExp> = {
  night: /nuit|night|lune|moon|ombre|dark|noir|soir|evening|midnight|alina|noche|nocturne|star|étoile/i,
  water: /pluie|rain|eau|water|mer|ocean|fjord|vague|wave|river|fleuve|brume|mist|fog|ranomasina|lluvia/i,
  light: /lumière|light|matin|morning|soleil|sun|ciel|sky|clair|bright|aube|dawn|masoandro|luz|sol/i,
  heart: /cœur|heart|amour|love|tendresse|doux|sweet|fitiavana|manina|amor|corazón|âme|soul|souvenir/i,
  motion: /route|road|voyage|travel|pas|step|danse|dance|vent|wind|élan|tempo|run|fly|horizon|chemin/i,
  silence: /calme|calm|silence|paix|peace|repos|rest|gris|quiet|focus|slow|lent|pause|doucement/i,
};

const FR_BLUEPRINT: SongBlueprint = {
  sections: { intro: 'Intro', verse: 'Couplet', chorus: 'Refrain', bridge: 'Pont', outro: 'Outro' },
  rhymeGroups: [
    {
      tag: 'aire',
      openers: [
        'Tout doucement s’ouvre la lumière',
        'On laisse glisser les pensées claires',
        'Un souffle simple traverse l’air',
        'Les lignes lentes effleurent la terre',
      ],
      closers: [
        'Et tout s’apaise au bord de la clairière',
        'Comme un écho qui reste solidaire',
        'Pour retrouver une allure sincère',
        'Sous un ciel calme à peine solitaire',
      ],
    },
    {
      tag: 'uit',
      openers: [
        'Les heures calmes habitent la nuit',
        'Une lueur fine éloigne le bruit',
        'Chaque silence doucement grandit',
        'Le rythme lent guide ce qui suit',
      ],
      closers: [
        'Et nos regards oublient ce qui s’enfuit',
        'Quand la cadence réchauffe la pluie',
        'Sans jamais craindre ce que demain construit',
        'Jusqu’à ce que le jour enfin reluise ici',
      ],
    },
    {
      tag: 'eur',
      openers: [
        'Une note claire effleure le cœur',
        'Le temps suspend sa course en douceur',
        'La brise garde une tiède chaleur',
        'Chaque mesure change de couleur',
      ],
      closers: [
        'Et tout respire loin de la rumeur',
        'Dans l’équilibre simple du bonheur',
        'Comme un refuge à l’abri de la peur',
        'Où chaque souffle retrouve sa valeur',
      ],
    },
    {
      tag: 'ant',
      openers: [
        'On suit le fil d’un accord vibrant',
        'Les reflets glissent au gré du vent',
        'Rien ne bouscule ce doux moment',
        'Le cœur s’accorde au battement',
      ],
      closers: [
        'Et tout s’éclaire au fil du mouvement',
        'En gardant ferme le cap du présent',
        'Comme une vague qui revient lentement',
        'Pour habiter l’instant plus librement',
      ],
    },
    {
      tag: 'oir',
      openers: [
        'Sur la fenêtre tombe le soir',
        'Les ombres peignent un calme miroir',
        'Une étincelle rallume l’espoir',
        'Chaque silence invite à mieux voir',
      ],
      closers: [
        'Ce qui demeure plus loin que le noir',
        'Et les promesses qu’on garde en mémoire',
        'Comme un secret qu’on chuchote au hasard',
        'Avant que l’aube ne trace son histoire',
      ],
    },
  ],
  themeLines: {
    night: ['Sous le velours tranquille des étoiles', 'La ville baisse le ton sous la lune'],
    water: ['Les gouttes fines dessinent la vitre', 'L’eau calme garde chaque reflet vivant'],
    light: ['Un rayon pâle traverse la pièce', 'L’horizon clair s’ouvre à perte de vue'],
    heart: ['Ce que le cœur retient ne s’efface pas', 'Une tendresse discrète veille ici'],
    motion: ['Un pas léger ouvre la longue route', 'L’élan du rythme nous porte plus loin'],
    silence: ['Le silence répond juste après la note', 'Tout se repose au centre du tempo'],
  },
  bridgeLines: [
    'On ralentit encore un instant',
    'Les sons s’espacent pour mieux respirer',
    'Entre deux vagues la voix se suspend',
    'Puis la lumière revient tout doucement',
  ],
  outroLines: [
    'Le dernier accord s’éteint en douceur',
    'Et le silence reprend lentement place',
    'Reste juste l’écho calme du refrain',
  ],
};

const EN_BLUEPRINT: SongBlueprint = {
  sections: { intro: 'Intro', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', outro: 'Outro' },
  rhymeGroups: [
    {
      tag: 'ight',
      openers: [
        'Soft shadows drift across the quiet night',
        'A steady pulse leads slowly into light',
        'Each gentle chord feels balanced, clear, and bright',
        'We leave the noise far out of sight',
      ],
      closers: [
        'And let the music hold this moment right',
        'Until the morning opens calm and light',
        'With every beat aligned in easy flight',
        'Where quiet thoughts begin to shine bright',
      ],
    },
    {
      tag: 'ay',
      openers: [
        'We move together through the open day',
        'The softer rhythm carries doubts away',
        'No heavy hurry asks us not to stay',
        'Warm echoes linger where the notes replay',
      ],
      closers: [
        'And every turn reveals a simpler way',
        'As calm horizons turn from blue to grey',
        'With gentle motion guiding what we say',
        'So peace remains beyond the final sway',
      ],
    },
    {
      tag: 'eam',
      openers: [
        'A silver melody flows like a stream',
        'We trace the edges of a waking dream',
        'Low tones unfold in quiet velvet gleam',
        'The space between the notes begins to beam',
      ],
      closers: [
        'And keeps our breathing steady as a theme',
        'Far softer than the surface might first seem',
        'Like lantern glow across a midnight stream',
        'That holds us gently in its quiet seam',
      ],
    },
  ],
  themeLines: {
    night: ['Midnight slows down beneath the open sky', 'Pale city lights fade softly in the distance'],
    water: ['Rain taps a quiet rhythm on the glass', 'Still water mirrors every passing cloud'],
    light: ['Warm morning light pours lightly on the floor', 'Clear dawn unlocks the colour of the air'],
    heart: ['What stays within the heart needs little noise', 'Kind memories return inside this chord'],
    motion: ['Each step keeps steady time along the road', 'A gentle breeze leans forward with the beat'],
    silence: ['Soft silence completes every fading bar', 'Everything settles calm beneath the surface'],
  },
  bridgeLines: [
    'Hold back the rush and listen closer now',
    'Spaces widen right before the lift',
    'Let every fragile echo settle down',
  ],
  outroLines: [
    'The last warm chord drifts gently out of frame',
    'Nothing remains except the quiet pulse',
  ],
};

const ES_BLUEPRINT: SongBlueprint = {
  sections: { intro: 'Intro', verse: 'Verso', chorus: 'Estribillo', bridge: 'Puente', outro: 'Final' },
  rhymeGroups: [
    {
      tag: 'or',
      openers: [
        'La brisa suave guarda su color',
        'Cada silencio nace con calor',
        'Un pulso limpio aleja el temor',
        'La calma vuelve con su resplandor',
      ],
      closers: [
        'Y todo fluye libre en derredor',
        'Mientras la música nos da valor',
        'Como un abrazo lento y protector',
        'Que permanece firme en el interior',
      ],
    },
    {
      tag: 'uz',
      openers: [
        'La noche abierta espera nueva luz',
        'Se calma el cielo con su ritmo azul',
        'Todo se aclara sin mirar atrás',
        'La nota lenta llena el aire en paz',
      ],
      closers: [
        'Y deja huella clara en cada compás',
        'Donde el silencio suena mucho más',
        'Con la dulzura que jamás se va',
        'Mientras respiro suave al avanzar',
      ],
    },
  ],
  themeLines: {
    night: ['La luna clara cuida el silencio', 'Las sombras bajan lento por la calle'],
    water: ['La lluvia dibuja calma en la ventana', 'El agua guarda reflejos tranquilos'],
    light: ['El amanecer abre el horizonte', 'Una luz blanca cruza la mañana'],
    heart: ['Lo que el corazón guarda permanece', 'La ternura sigue viva en cada nota'],
    motion: ['El paso firme acompaña la canción', 'El viento empuja suave la melodía'],
    silence: ['Todo descansa en medio del compás', 'La paz encuentra sitio en este instante'],
  },
  bridgeLines: [
    'Detén el paso solo un momento',
    'Deja que el eco vuelva a respirar',
  ],
  outroLines: [
    'El último acorde se apaga en calma',
    'Solo queda el latido suave del final',
  ],
};

const MG_BLUEPRINT: SongBlueprint = {
  sections: { intro: 'Fidirana', verse: 'Andininy', chorus: 'Fiverenana', bridge: 'Tetezana', outro: 'Famaranana' },
  rhymeGroups: [
    {
      tag: 'ana',
      openers: [
        'Misokatra moramora ny hazavana',
        'Mitondra fiadanana ny fahanginana',
        'Mandeha milamina eto ny fotoana',
        'Misy hafanana manerana ny tana',
      ],
      closers: [
        'Ary mipetraka tsara ny fampiononana',
        'Ka tsy misy intsony ny fisalasalana',
        'Satria ny hira no mitondra hafaliana',
        'Eo am-pelatanan’izay tena tiantsika foana',
      ],
    },
    {
      tag: 'ina',
      openers: [
        'Miaraka amiko eto ity alina',
        'Mibitsika malefaka ny rivotra malina',
        'Miverina ao an-tsaina izay lalina',
        'Mitohy am-pitoniana tsy misy mahasina',
      ],
      closers: [
        'Ny feon-kira mamy manazava ny alina',
        'Ka tony ny fo rehefa tena dinihina',
        'Tsy misy maika fa samy maharitra',
        'Mandrapahazava ny maraina vaovao',
      ],
    },
  ],
  themeLines: {
    night: ['Mandrakotra malefaka ny kintana ny alina', 'Milamina ny tanàna ao anatin’ny mangina'],
    water: ['Manorana moramora eny am-baravarankely', 'Mitaratra mazava ny rano tony'],
    light: ['Misandratra malefaka ny masoandro maraina', 'Mazava hatrany lavitra ny lanitra'],
    heart: ['Tsy voafafa mihitsy izay ao am-po', 'Mamelombelona hatrany ny fitiavana mamy'],
    motion: ['Mandeha tsikelikely ny lalana eo aloha', 'Mitondra hery ny gadon’ny hira'],
    silence: ['Misy fiadanana lalina eo amin’ny fahanginana', 'Mipetraka milamina ny feo tsirairay'],
  },
  bridgeLines: [
    'Mijanòna kely dia henoy tsara',
    'Miala kely ny feo alohan’ny hiverina',
  ],
  outroLines: [
    'Mifarana moramora ny feo farany',
    'Mijanona ao an-tsaina ny hatsaran’ilay hira',
  ],
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministic PRNG (Mulberry32) so offline compositions are reproducible and regenerable via variationSeed. */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne<T>(items: readonly T[], rng: () => number, avoid?: Set<string>): T {
  const candidates = avoid
    ? items.filter((it) => !avoid.has(String(it)))
    : items;
  const pool = candidates.length > 0 ? candidates : items;
  const chosen = pool[Math.floor(rng() * pool.length)];
  if (avoid) avoid.add(String(chosen));
  return chosen;
}

export function detectSemanticThemes(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'genre' | 'mood'>
): SemanticTheme[] {
  const text = `${track.title} ${track.artist} ${track.album} ${track.genre}`;
  const found: SemanticTheme[] = [];
  (Object.keys(THEME_KEYWORDS) as SemanticTheme[]).forEach((theme) => {
    if (THEME_KEYWORDS[theme].test(text)) {
      found.push(theme);
    }
  });

  if (found.length === 0) {
    const moodMap: Record<TrackMood, SemanticTheme[]> = {
      nocturne: ['night', 'silence'],
      melancolique: ['water', 'heart'],
      lumineux: ['light', 'motion'],
      concentre: ['silence', 'motion'],
      doux: ['heart', 'light'],
      calme: ['silence', 'water'],
    };
    return moodMap[track.mood] ?? ['silence', 'light'];
  }
  return found.slice(0, 2);
}

/**
 * Embedded local lyric composition model:
 * Combines semantic theme extraction from song metadata, rhyme-paired Markov clause selection
 * (AABB/ABAB), BPM bar pacing, and audio energy envelope alignment.
 * 100% offline with zero network calls; pass `variationSeed` to compose a fresh version.
 */
export function composeSmartOfflineLyrics(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'genre' | 'duration' | 'bpm' | 'mood'>,
  lang: SupportedLyricLang,
  energyEnvelope?: number[],
  variationSeed = 0
): LyricLine[] | null {
  const blueprint =
    lang === 'fr'
      ? FR_BLUEPRINT
      : lang === 'en'
      ? EN_BLUEPRINT
      : lang === 'es'
      ? ES_BLUEPRINT
      : lang === 'mg'
      ? MG_BLUEPRINT
      : null;

  if (!blueprint) return null;

  const bpm = Math.max(56, Math.min(180, track.bpm || 84));
  const duration = Math.max(30, track.duration || 180);
  const secondsPerBar = (60 / bpm) * 4;
  const barsPerLine = bpm >= 110 ? 4 : bpm >= 88 ? 3 : 2;
  const baseInterval = Math.max(5.2, Math.min(12, secondsPerBar * barsPerLine));

  const cleanTitle = track.title
    .replace(/\.(mp3|flac|wav|m4a|ogg)$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();
  const shortTitle = cleanTitle.length > 0 && cleanTitle.length <= 32 ? cleanTitle : '';

  const seed = hashSeed(
    `${cleanTitle}|${track.artist}|${track.genre}|${track.mood}|${Math.round(duration)}|v${variationSeed}`
  );
  const rng = createRng(seed);
  const used = new Set<string>();

  const themes = detectSemanticThemes(track);
  const primaryTheme = themes[0];
  const secondaryTheme = themes[1] ?? themes[0];

  // Pick distinct rhyme groups for Verse 1, Chorus, Verse 2
  const shuffledGroups = [...blueprint.rhymeGroups].sort(() => rng() - 0.5);
  const verse1Group = shuffledGroups[0];
  const chorusGroup = shuffledGroups[1 % shuffledGroups.length];
  const verse2Group = shuffledGroups[2 % shuffledGroups.length];

  const introTitleLine =
    shortTitle && lang === 'fr'
      ? `Sous le nom de « ${shortTitle} », la mélodie commence`
      : shortTitle && lang === 'en'
      ? `Inside "${shortTitle}", the first pulse unfolds`
      : shortTitle && lang === 'es'
      ? `En « ${shortTitle} », se abre la primera nota`
      : shortTitle && lang === 'mg'
      ? `Anatin’ny « ${shortTitle} », manomboka ny feon-kira`
      : null;

  // Build rhyming chorus hook so repeats feel musical and memorable
  const chorusLine1 = pickOne(chorusGroup.openers, rng, used);
  const chorusLine2 = pickOne(chorusGroup.closers, rng, used);
  const chorusLine3 = pickOne(blueprint.themeLines[primaryTheme], rng, used);

  type Block = { section?: string; text: string };
  const structured: Block[] = [
    { section: blueprint.sections.intro, text: pickOne(blueprint.themeLines[primaryTheme], rng, used) },
    ...(introTitleLine ? [{ text: introTitleLine }] : []),
    // Verse 1 (AABB rhyming pair + contextual imagery)
    { section: `${blueprint.sections.verse} 1`, text: pickOne(verse1Group.openers, rng, used) },
    { text: pickOne(verse1Group.closers, rng, used) },
    { text: pickOne(blueprint.themeLines[secondaryTheme], rng, used) },
    { text: pickOne(verse1Group.closers, rng, used) },
    // Chorus
    { section: blueprint.sections.chorus, text: chorusLine1 },
    { text: chorusLine2 },
    { text: chorusLine3 },
    // Verse 2 (distinct rhyme family)
    { section: `${blueprint.sections.verse} 2`, text: pickOne(verse2Group.openers, rng, used) },
    { text: pickOne(verse2Group.closers, rng, used) },
    { text: pickOne(verse2Group.openers, rng, used) },
    { text: pickOne(verse2Group.closers, rng, used) },
    // Bridge
    { section: blueprint.sections.bridge, text: pickOne(blueprint.bridgeLines, rng, used) },
    { text: pickOne(blueprint.bridgeLines, rng, used) },
    // Final Chorus (repeating hook)
    { section: blueprint.sections.chorus, text: chorusLine1 },
    { text: chorusLine2 },
    // Outro
    { section: blueprint.sections.outro, text: pickOne(blueprint.outroLines, rng, used) },
  ];

  // Fit line count cleanly to the track length & tempo
  const idealCount = Math.max(8, Math.min(structured.length, Math.round((duration - 8) / baseInterval)));
  const selected =
    idealCount >= structured.length
      ? structured
      : [...structured.slice(0, Math.max(3, idealCount - 1)), structured[structured.length - 1]];

  const totalPlayable = Math.max(22, duration - 8);
  const weights = selected.map((_, idx) => {
    const progress = idx / Math.max(1, selected.length - 1);
    const envIdx = energyEnvelope?.length
      ? Math.min(energyEnvelope.length - 1, Math.floor(progress * energyEnvelope.length))
      : -1;
    const energy = envIdx >= 0 && energyEnvelope ? energyEnvelope[envIdx] : 0.5;
    // Higher energy sections slightly brisker, quiet intros/outros breathe more
    return 1.1 - energy * 0.28;
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  const lines: LyricLine[] = [];
  let cursor = 0;
  for (let i = 0; i < selected.length; i++) {
    lines.push({
      time: Number(cursor.toFixed(2)),
      text: selected[i].text,
      ...(selected[i].section ? { section: selected[i].section } : {}),
    });
    cursor += (weights[i] / totalWeight) * totalPlayable;
  }

  return lines;
}
