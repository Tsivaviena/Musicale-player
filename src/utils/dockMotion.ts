import type { NavTab, Playlist, Track } from '../types/music';

export const MINI_PLAYER_HIDE_DELAY_MS = 10_000;

export const TAB_ORDER_LIST: NavTab[] = ['home', 'library', 'playlists', 'settings'];

export interface DropletKeyframeState {
  scaleX: number[];
  scaleY: number[];
  borderRadius: string[];
  durationSec: number;
}

/**
 * Generates expressive liquid "water droplet" keyframes for the floating dock indicator
 * sliding from `fromIndex` to `toIndex`. Further jumps stretch more dramatically mid-flight.
 */
export function computeDropletKeyframes(
  fromIndex: number,
  toIndex: number
): DropletKeyframeState {
  const distance = Math.abs(toIndex - fromIndex);
  if (distance === 0) {
    return {
      scaleX: [1, 1],
      scaleY: [1, 1],
      borderRadius: ['20px', '20px'],
      durationSec: 0.2,
    };
  }

  const stretch = Math.min(1.52, 1.18 + distance * 0.12);
  const squish = Math.max(0.74, 0.9 - distance * 0.045);
  const durationSec = Math.min(0.56, 0.36 + distance * 0.06);

  return {
    scaleX: [1, stretch, 0.93, 1.03, 1],
    scaleY: [1, squish, 1.08, 0.98, 1],
    borderRadius: ['20px', '999px', '24px', '19px', '20px'],
    durationSec: Number(durationSec.toFixed(2)),
  };
}

/**
 * Decides whether a horizontal swipe navigates to the previous or next tab.
 * Returns null if the gesture is too short, mostly vertical, or hits the edge.
 */
export function resolveTabSwipe(
  currentTab: NavTab,
  deltaX: number,
  deltaY: number,
  velocityX: number = 0
): NavTab | null {
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);

  // Must be clearly horizontal
  if (absX < 36 || absY > absX * 0.72) {
    return null;
  }

  const isFlick = Math.abs(velocityX) >= 340 && absX >= 42;
  const isDeepSwipe = absX >= 72;
  if (!isFlick && !isDeepSwipe) {
    return null;
  }

  const idx = TAB_ORDER_LIST.indexOf(currentTab);
  if (idx < 0) return null;

  // Swiping LEFT (negative deltaX) advances to the next tab on the right
  if (deltaX < 0 && idx < TAB_ORDER_LIST.length - 1) {
    return TAB_ORDER_LIST[idx + 1];
  }
  // Swiping RIGHT (positive deltaX) returns to the previous tab on the left
  if (deltaX > 0 && idx > 0) {
    return TAB_ORDER_LIST[idx - 1];
  }
  return null;
}

export type PlayerSurface = 'none' | 'fullscreen' | 'hero' | 'dock';

/**
 * Pure single-instance player visibility helpers.
 * Guarantee at most ONE player interface is visible on screen at any time:
 * - 'none': clean app with floating dock only
 * - 'fullscreen': full-screen player sheet
 * - 'hero': compact top card on Home
 * - 'dock': compact mini-player fused above the floating dock
 */
export function isHeroPlayerActive(surface: PlayerSurface): boolean {
  return surface === 'hero';
}

export function isDockPlayerActive(surface: PlayerSurface): boolean {
  return surface === 'dock';
}

export function isFullscreenPlayerActive(surface: PlayerSurface): boolean {
  return surface === 'fullscreen';
}

/**
 * Computes the next surface when pausing in 'dock' exceeds the 10-second grace window.
 */
export function resolvePausedSurface(
  surface: PlayerSurface,
  isPlaying: boolean,
  pausedAtMs: number | null,
  nowMs: number,
  hideDelayMs: number = MINI_PLAYER_HIDE_DELAY_MS
): PlayerSurface {
  if (surface !== 'dock' || isPlaying || pausedAtMs === null) return surface;
  return nowMs - pausedAtMs >= hideDelayMs ? 'none' : 'dock';
}

/**
 * Determines whether the mobile mini-player fused above the floating dock should be visible.
 */
export function shouldShowMiniPlayer(
  hasStartedPlayback: boolean,
  isPlaying: boolean,
  pausedAtMs: number | null,
  nowMs: number,
  hideDelayMs: number = MINI_PLAYER_HIDE_DELAY_MS
): boolean {
  if (!hasStartedPlayback) return false;
  if (isPlaying) return true;
  if (pausedAtMs === null) return false;
  return nowMs - pausedAtMs < hideDelayMs;
}

export interface ExtraHomeCategoryCard {
  id: string;
  kind: 'playlist' | 'artist' | 'genre' | 'album';
  title: string;
  subtitle: string;
  query: string;
  count: number;
  coverUrl: string | null;
  fallbackHue: number;
}

/**
 * Builds expressive extra discovery cards revealed when dragging/pulling down
 * the Home cards zone: Playlists, Artistes, Genres, and Albums.
 */
export function buildExtraCategoryCards(
  tracks: readonly Track[],
  playlists: readonly Playlist[]
): ExtraHomeCategoryCard[] {
  const cards: ExtraHomeCategoryCard[] = [];

  const usedCovers = new Set<string>();
  const pickDistinctCover = (candidates: Array<string | null | undefined>): string | null => {
    for (const url of candidates) {
      if (url && !usedCovers.has(url)) {
        usedCovers.add(url);
        return url;
      }
    }
    const fallback = candidates.find((u): u is string => Boolean(u)) ?? null;
    if (fallback) usedCovers.add(fallback);
    return fallback;
  };

  if (playlists.length > 0) {
    const cover = pickDistinctCover(playlists.map((p) => p.coverUrl));
    cards.push({
      id: 'cat-playlists',
      kind: 'playlist',
      title: 'Playlists',
      subtitle: `${playlists.length} sélection${playlists.length > 1 ? 's' : ''}`,
      query: '',
      count: playlists.length,
      coverUrl: cover,
      fallbackHue: 222,
    });
  }

  const artistMap = new Map<string, Track[]>();
  const genreMap = new Map<string, Track[]>();
  const albumMap = new Map<string, Track[]>();

  for (const t of tracks) {
    const a = t.artist?.trim();
    if (a && a.toLowerCase() !== 'artiste inconnu') {
      artistMap.set(a, [...(artistMap.get(a) ?? []), t]);
    }
    const g = t.genre?.trim();
    if (g && g.toLowerCase() !== 'local') {
      genreMap.set(g, [...(genreMap.get(g) ?? []), t]);
    }
    const al = t.album?.trim();
    if (al && !/^(music|bibliothèque locale|import local)$/i.test(al)) {
      albumMap.set(al, [...(albumMap.get(al) ?? []), t]);
    }
  }

  const allTrackCovers = tracks.map((t) => t.artworkUrl);

  const sortedArtists = [...artistMap.entries()].sort((a, b) => b[1].length - a[1].length);
  const topArtist = sortedArtists[0];
  if (topArtist) {
    const cover = pickDistinctCover([
      ...topArtist[1].map((t) => t.artworkUrl),
      ...sortedArtists.flatMap(([, list]) => list.map((t) => t.artworkUrl)),
      ...allTrackCovers,
    ]);
    cards.push({
      id: `cat-artist-${topArtist[0]}`,
      kind: 'artist',
      title: 'Artistes',
      subtitle: `${artistMap.size} · ${topArtist[0]}`,
      query: topArtist[0],
      count: artistMap.size,
      coverUrl: cover,
      fallbackHue: topArtist[1][0]?.fallbackHue ?? 28,
    });
  }

  const sortedGenres = [...genreMap.entries()].sort((a, b) => b[1].length - a[1].length);
  const topGenre = sortedGenres[0];
  if (topGenre) {
    const cover = pickDistinctCover([
      ...topGenre[1].map((t) => t.artworkUrl),
      ...sortedGenres.flatMap(([, list]) => list.map((t) => t.artworkUrl)),
      ...allTrackCovers,
    ]);
    cards.push({
      id: `cat-genre-${topGenre[0]}`,
      kind: 'genre',
      title: 'Genres',
      subtitle: `${genreMap.size} · ${topGenre[0]}`,
      query: topGenre[0],
      count: genreMap.size,
      coverUrl: cover,
      fallbackHue: topGenre[1][0]?.fallbackHue ?? 160,
    });
  }

  const sortedAlbums = [...albumMap.entries()].sort((a, b) => b[1].length - a[1].length);
  const topAlbum = sortedAlbums[0];
  if (topAlbum) {
    const cover = pickDistinctCover([
      ...topAlbum[1].map((t) => t.artworkUrl),
      ...sortedAlbums.flatMap(([, list]) => list.map((t) => t.artworkUrl)),
      ...allTrackCovers,
    ]);
    cards.push({
      id: `cat-album-${topAlbum[0]}`,
      kind: 'album',
      title: 'Albums',
      subtitle: `${albumMap.size} · ${topAlbum[0]}`,
      query: topAlbum[0],
      count: albumMap.size,
      coverUrl: cover,
      fallbackHue: topAlbum[1][0]?.fallbackHue ?? 260,
    });
  }

  return cards;
}
