import type { Playlist, SortField, Track } from '../types/music';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function extractTrackMetaFromFilename(filename: string): { title: string; artist: string } {
  const cleaned = filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\b(official|officiel|lyrics?|lyric video|audio|video|hd|hq|4k|128k|320k|mp3|flac|m4a|remastered)\b/gi, ' ')
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const normalizeWords = (text: string) =>
    text
      .split(' ')
      .filter(Boolean)
      .map((w) => (w.length > 1 && w === w.toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w))
      .join(' ');

  const dashParts = cleaned.split(/\s+-\s+/);
  if (dashParts.length >= 2) {
    return {
      artist: normalizeWords(dashParts[0].trim()) || 'Artiste local',
      title: normalizeWords(dashParts.slice(1).join(' - ').trim()) || normalizeWords(cleaned),
    };
  }
  return {
    title: normalizeWords(cleaned) || 'Piste locale',
    artist: 'Fichier local',
  };
}

export function sortTracks(
  tracks: Track[],
  field: SortField,
  direction: 'asc' | 'desc' = 'asc'
): Track[] {
  const copy = [...tracks];
  const factor = direction === 'asc' ? 1 : -1;

  copy.sort((a, b) => {
    switch (field) {
      case 'title':
        return a.title.localeCompare(b.title, 'fr') * factor;
      case 'artist':
        return a.artist.localeCompare(b.artist, 'fr') * factor;
      case 'plays':
        return (a.playCount - b.playCount) * factor;
      case 'duration':
        return (a.duration - b.duration) * factor;
      case 'recent':
      default:
        return (a.lastPlayedAt - b.lastPlayedAt) * factor;
    }
  });

  return copy;
}

export function buildSmartPlaylists(tracks: Track[]): Playlist[] {
  const now = Date.now();
  const favorites = tracks.filter((t) => t.favorite).map((t) => t.id);
  const recents = [...tracks]
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
    .slice(0, 6)
    .map((t) => t.id);
  const night = tracks
    .filter((t) => t.mood === 'nocturne' || t.mood === 'calme' || t.bpm <= 84)
    .map((t) => t.id);
  const focus = tracks
    .filter(
      (t) =>
        t.mood === 'concentre' ||
        t.genre.toLowerCase().includes('ambient') ||
        t.genre.toLowerCase().includes('minimal') ||
        (t.bpm >= 76 && t.bpm <= 96)
    )
    .map((t) => t.id);
  const bright = tracks
    .filter((t) => t.mood === 'lumineux' || t.bpm >= 88)
    .map((t) => t.id);
  const discovery = [...tracks]
    .sort((a, b) => a.playCount - b.playCount)
    .slice(0, Math.min(4, tracks.length))
    .map((t) => t.id);

  const usedCovers = new Set<string>();
  const coverOf = (ids: string[]) => {
    for (const id of ids) {
      const url = tracks.find((t) => t.id === id)?.artworkUrl;
      if (url && !usedCovers.has(url)) {
        usedCovers.add(url);
        return url;
      }
    }
    return tracks.find((t) => t.id === ids[0])?.artworkUrl ?? null;
  };

  const list: Playlist[] = [
    {
      id: 'smart-favorites',
      name: 'Favoris',
      description: 'Sélection enregistrée localement',
      trackIds: favorites,
      isSmart: true,
      smartRule: 'Titres marqués comme favoris',
      createdAt: now,
      updatedAt: now,
      coverUrl: coverOf(favorites),
    },
    {
      id: 'smart-night',
      name: 'Nuit calme',
      description: 'Tempos lents et atmosphères feutrées',
      trackIds: night,
      isSmart: true,
      smartRule: 'BPM ≤ 84 ou ambiance nocturne',
      createdAt: now,
      updatedAt: now,
      coverUrl: coverOf(night),
    },
    {
      id: 'smart-focus',
      name: 'Focus continu',
      description: 'Flux régulier pour lire ou travailler',
      trackIds: focus,
      isSmart: true,
      smartRule: 'Cadence stable entre 76 et 96 BPM',
      createdAt: now,
      updatedAt: now,
      coverUrl: coverOf(focus),
    },
    {
      id: 'smart-energy',
      name: 'Élan doux',
      description: 'Textures lumineuses et rythme soutenu',
      trackIds: bright,
      isSmart: true,
      smartRule: 'BPM ≥ 88 ou mood lumineux',
      createdAt: now,
      updatedAt: now,
      coverUrl: coverOf(bright),
    },
    {
      id: 'smart-discovery',
      name: 'À redécouvrir',
      description: 'Titres les moins écoutés de la bibliothèque',
      trackIds: discovery,
      isSmart: true,
      smartRule: 'Faible nombre d’écoutes',
      createdAt: now,
      updatedAt: now,
      coverUrl: coverOf(discovery),
    },
    {
      id: 'smart-recents',
      name: 'Écoutés récemment',
      description: 'Historique de lecture ordonné',
      trackIds: recents,
      isSmart: true,
      smartRule: 'Dernières lectures',
      createdAt: now,
      updatedAt: now,
      coverUrl: coverOf(recents),
    },
  ];

  // Always lead the Home carousel with populated playlists carrying real artwork
  return list.sort((a, b) => {
    const aHasTracks = a.trackIds.length > 0 ? 1 : 0;
    const bHasTracks = b.trackIds.length > 0 ? 1 : 0;
    if (aHasTracks !== bHasTracks) return bHasTracks - aHasTracks;
    const aHasCover = a.coverUrl ? 1 : 0;
    const bHasCover = b.coverUrl ? 1 : 0;
    return bHasCover - aHasCover;
  });
}

export function generatePromptSmartPlaylist(
  tracks: Track[],
  prompt: string
): { name: string; description: string; trackIds: string[] } {
  const normalized = prompt.trim().toLowerCase();
  const tokens = normalized.split(/[^a-zàâäéèêëîïôöùûüç0-9]+/i).filter(Boolean);

  const wantsNight = tokens.some((w) => ['nuit', 'soir', 'calme', 'dormir', 'sleep', 'night', 'doux'].includes(w));
  const wantsFocus = tokens.some((w) => ['focus', 'travail', 'étude', 'etude', 'lire', 'concentration', 'minimal'].includes(w));
  const wantsRain = tokens.some((w) => ['pluie', 'gris', 'hiver', 'triste', 'mélancolique', 'melancolique'].includes(w));
  const wantsMorning = tokens.some((w) => ['matin', 'soleil', 'lumière', 'lumiere', 'énergie', 'energie', 'sport', 'route'].includes(w));
  const wantsFav = tokens.some((w) => ['favori', 'favoris', 'aimé', 'top', 'best'].includes(w));

  const scored = tracks.map((track) => {
    let score = 0;
    const haystack = `${track.title} ${track.artist} ${track.album} ${track.genre} ${track.mood}`.toLowerCase();
    for (const token of tokens) {
      if (token.length >= 3 && haystack.includes(token)) score += 4;
    }
    if (wantsNight && (track.mood === 'nocturne' || track.mood === 'calme' || track.bpm <= 82)) score += 5;
    if (wantsFocus && (track.mood === 'concentre' || track.genre.toLowerCase().includes('ambient') || track.bpm <= 94)) score += 5;
    if (wantsRain && (track.mood === 'melancolique' || track.title.toLowerCase().includes('pluie'))) score += 6;
    if (wantsMorning && (track.mood === 'lumineux' || track.mood === 'doux' || track.bpm >= 88)) score += 5;
    if (wantsFav && track.favorite) score += 6;
    if (score === 0) score += Math.max(0, 3 - track.playCount * 0.05);
    return { track, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = scored.filter((s) => s.score > 2).slice(0, 4);
  const fallback = selected.length >= 2 ? selected : scored.slice(0, Math.min(4, scored.length));

  const cleanTitle = prompt.trim()
    ? prompt.trim().slice(0, 32).replace(/^./, (c) => c.toUpperCase())
    : 'Mix intelligent';

  return {
    name: cleanTitle,
    description: 'Sélection assemblée par le moteur embarqué Tucana',
    trackIds: fallback.map((s) => s.track.id),
  };
}
