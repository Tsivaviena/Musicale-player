import type { Playlist, Track } from '../types/music';

const PREFERRED_SPOTLIGHT_IDS = [
  'smart-favorites',
  'smart-recents',
  'smart-night',
  'smart-discovery',
  'smart-focus',
  'smart-energy',
];

/**
 * Selects up to `maxCards` uniform spotlight playlists for the Home 2x2 / 4-column grid,
 * prioritizing populated playlists and assigning distinct cover artwork whenever available.
 */
export function selectHomeSpotlightCards(
  smartPlaylists: readonly Playlist[],
  tracks: readonly Track[],
  maxCards: number = 4
): Playlist[] {
  if (maxCards <= 0 || smartPlaylists.length === 0) return [];

  const byId = new Map(smartPlaylists.map((p) => [p.id, p]));
  const ordered: Playlist[] = [];

  for (const id of PREFERRED_SPOTLIGHT_IDS) {
    const found = byId.get(id);
    if (found) ordered.push(found);
  }
  for (const pl of smartPlaylists) {
    if (!ordered.some((o) => o.id === pl.id)) {
      ordered.push(pl);
    }
  }

  // Keep populated playlists ahead of empty ones while preserving curated preference order
  const prioritized = [...ordered].sort((a, b) => {
    const aHas = a.trackIds.length > 0 ? 1 : 0;
    const bHas = b.trackIds.length > 0 ? 1 : 0;
    return bHas - aHas;
  });

  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const usedCovers = new Set<string>();
  const allCovers = tracks.map((t) => t.artworkUrl).filter((u): u is string => Boolean(u));

  return prioritized.slice(0, maxCards).map((pl) => {
    const candidateCovers = [
      pl.coverUrl,
      ...pl.trackIds.map((id) => trackById.get(id)?.artworkUrl ?? null),
      ...allCovers,
    ].filter((u): u is string => Boolean(u));

    let chosenCover: string | null = null;
    for (const url of candidateCovers) {
      if (!usedCovers.has(url)) {
        chosenCover = url;
        usedCovers.add(url);
        break;
      }
    }
    if (!chosenCover) {
      chosenCover = pl.coverUrl ?? candidateCovers[0] ?? null;
    }

    return {
      ...pl,
      coverUrl: chosenCover,
    };
  });
}

/**
 * Returns the most recently played tracks capped to `limit` items for the compact Home list.
 */
export function getHomeRecentTracks(tracks: readonly Track[], limit: number = 5): Track[] {
  if (limit <= 0 || tracks.length === 0) return [];
  return [...tracks].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, limit);
}

/**
 * Picks a random track to play immediately when tapping Shuffle on Home,
 * avoiding repeating the currently active track when multiple tracks exist.
 */
export function pickShuffleTrack(
  tracks: readonly Track[],
  excludeTrackId?: string | null,
  randomFn: () => number = Math.random
): Track | null {
  if (tracks.length === 0) return null;
  if (tracks.length === 1) return tracks[0];

  const pool = excludeTrackId ? tracks.filter((t) => t.id !== excludeTrackId) : tracks;
  const activePool = pool.length > 0 ? pool : tracks;
  const raw = randomFn();
  const clamped = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999, raw)) : 0;
  const idx = Math.floor(clamped * activePool.length);
  return activePool[idx] ?? activePool[0] ?? null;
}

/**
 * Formats a concise unboxed subtitle for spotlight cards without pill clutter.
 */
export function formatPlaylistCount(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  return `${safe} titre${safe > 1 ? 's' : ''}`;
}

/**
 * Returns a crisp display label for Home spotlight cards so 2×2 mobile cards never truncate.
 */
export function getHomeCardLabel(playlist: Pick<Playlist, 'id' | 'name'>): string {
  if (playlist.id === 'smart-recents') return 'Récents';
  return playlist.name;
}
