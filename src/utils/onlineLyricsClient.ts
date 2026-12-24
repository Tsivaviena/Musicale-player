import type { LyricLine } from '../types/music';
import { normalizePlainLyrics, parseLrc } from './lyricsEngine';

export interface LrcLibCandidate {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

export interface OnlineLyricsResult {
  lines: LyricLine[];
  synced: boolean;
  providerLabel: string;
}

const NOISE_PATTERNS: RegExp[] = [
  /\.(mp3|flac|wav|m4a|ogg|aac|opus|wma)$/i,
  /^\s*\d{1,3}\s*[-._)]\s*/,
  /\(\s*(official|officiel|music|lyric|lyrics|audio|video|hd|hq|4k|visualizer|remaster(?:ed)?|live|acoustic|version|clip)[^)]*\)/gi,
  /\[\s*(official|officiel|music|lyric|lyrics|audio|video|hd|hq|4k|visualizer|remaster(?:ed)?|live|acoustic|version|clip)[^\]]*\]/gi,
  /\s+(feat\.?|ft\.?|featuring)\s+[^([\]]+$/gi,
];

const UNKNOWN_ARTIST_TOKENS = new Set([
  '',
  'unknown',
  '<unknown>',
  'artiste inconnu',
  'unknown artist',
  'local',
  'various artists',
]);

/**
 * Cleans real-world phone MP3 titles & filenames for accurate lyrics matching.
 * Preserves Unicode letters across all languages (Latin, CJK, Arabic, Cyrillic, Malagasy).
 */
export function cleanQueryText(raw: string): string {
  if (!raw) return '';
  let text = raw.replace(/[_]+/g, ' ');
  for (const pattern of NOISE_PATTERNS) {
    text = text.replace(pattern, ' ');
  }
  return text.replace(/\s+/g, ' ').trim();
}

export function isUsableArtist(artist: string): boolean {
  return !UNKNOWN_ARTIST_TOKENS.has(artist.trim().toLowerCase());
}

/**
 * Builds prioritized search queries from messy or clean metadata.
 */
export function buildSearchQueries(title: string, artist: string): string[] {
  const cleanTitle = cleanQueryText(title);
  const cleanArtist = isUsableArtist(artist) ? cleanQueryText(artist) : '';
  const queries: string[] = [];

  const pushUnique = (q: string) => {
    const norm = q.trim();
    if (norm.length >= 2 && !queries.includes(norm)) {
      queries.push(norm);
    }
  };

  if (cleanArtist && cleanTitle) {
    pushUnique(`${cleanArtist} ${cleanTitle}`);
    pushUnique(`${cleanTitle} ${cleanArtist}`);
  }
  if (cleanTitle) {
    // Handle "Artist - Title" accidentally stuffed inside title tag
    const dashParts = cleanTitle.split(/\s+[-–—]\s+/);
    if (dashParts.length === 2 && dashParts[0].length >= 2 && dashParts[1].length >= 2) {
      pushUnique(`${dashParts[0]} ${dashParts[1]}`);
      pushUnique(dashParts[1]);
    }
    pushUnique(cleanTitle);
  }
  return queries;
}

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((tok) => tok.length >= 2);
}

/**
 * Scores LRCLIB search candidates by title/artist match, duration proximity, and synced timing.
 */
export function pickBestLrcLibCandidate(
  candidates: readonly LrcLibCandidate[],
  title: string,
  artist: string,
  duration: number
): LrcLibCandidate | null {
  if (!candidates || candidates.length === 0) return null;

  const titleTokens = new Set(tokenize(cleanQueryText(title)));
  const artistTokens = isUsableArtist(artist) ? new Set(tokenize(cleanQueryText(artist))) : new Set<string>();

  let best: LrcLibCandidate | null = null;
  let bestScore = -Infinity;

  for (const item of candidates) {
    const hasSynced = Boolean(item.syncedLyrics && item.syncedLyrics.trim().length > 0);
    const hasPlain = Boolean(item.plainLyrics && item.plainLyrics.trim().length > 0);
    if (!hasSynced && !hasPlain) continue;

    let score = hasSynced ? 40 : 12;

    const itemTitleTokens = tokenize(cleanQueryText(item.trackName || ''));
    const itemArtistTokens = tokenize(cleanQueryText(item.artistName || ''));

    let titleHits = 0;
    for (const tok of itemTitleTokens) {
      if (titleTokens.has(tok)) titleHits++;
    }
    score += titleTokens.size > 0 ? (titleHits / titleTokens.size) * 45 : 0;

    if (artistTokens.size > 0) {
      let artistHits = 0;
      for (const tok of itemArtistTokens) {
        if (artistTokens.has(tok)) artistHits++;
      }
      score += (artistHits / artistTokens.size) * 30;
    }

    if (duration > 15 && typeof item.duration === 'number' && item.duration > 15) {
      const diff = Math.abs(item.duration - duration);
      if (diff <= 4) score += 20;
      else if (diff <= 12) score += 10;
      else if (diff <= 25) score += 0;
      else score -= Math.min(25, diff * 0.4);
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return best;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6500): Promise<T | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Searches real synchronized lyrics directly from the client/APK via LRCLIB (CORS-enabled, zero key).
 * Falls back to the backend proxy (/api/lyrics/search) only when available on web deployments.
 */
export async function searchLyricsOnline(params: {
  title: string;
  artist: string;
  album?: string;
  genre?: string;
  mood?: string;
  duration: number;
  bpm?: number;
  allowServerAiFallback: boolean;
}): Promise<OnlineLyricsResult | null> {
  const cleanTitle = cleanQueryText(params.title);
  const cleanArtist = isUsableArtist(params.artist) ? cleanQueryText(params.artist) : '';
  const duration = Math.max(15, Math.round(params.duration || 180));

  // 1) Try exact match on LRCLIB when artist is known
  if (cleanTitle && cleanArtist) {
    const exactParams = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (params.album && params.album.toLowerCase() !== 'music') {
      exactParams.set('album_name', params.album);
    }
    if (duration > 15) exactParams.set('duration', String(duration));

    const exact = await fetchJsonWithTimeout<LrcLibCandidate>(
      `https://lrclib.net/api/get?${exactParams.toString()}`
    );
    if (exact?.syncedLyrics?.trim()) {
      const parsed = parseLrc(exact.syncedLyrics);
      if (parsed.length > 0) {
        return { lines: parsed, synced: true, providerLabel: 'LRCLIB · Synchronisé' };
      }
    }
    if (exact?.plainLyrics?.trim()) {
      const lines = normalizePlainLyrics(exact.plainLyrics, duration);
      if (lines.length > 0) {
        return { lines, synced: false, providerLabel: 'LRCLIB' };
      }
    }
  }

  // 2) Try multi-variant fuzzy search directly against LRCLIB (handles any language & filename format)
  const queries = buildSearchQueries(params.title, params.artist);
  for (const q of queries) {
    const list = await fetchJsonWithTimeout<LrcLibCandidate[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`
    );
    if (!Array.isArray(list) || list.length === 0) continue;

    const best = pickBestLrcLibCandidate(list, params.title, params.artist, duration);
    if (!best) continue;

    if (best.syncedLyrics?.trim()) {
      const parsed = parseLrc(best.syncedLyrics);
      if (parsed.length > 0) {
        return { lines: parsed, synced: true, providerLabel: 'LRCLIB · Synchronisé' };
      }
    }
    if (best.plainLyrics?.trim()) {
      const lines = normalizePlainLyrics(best.plainLyrics, duration);
      if (lines.length > 0) {
        return { lines, synced: false, providerLabel: 'LRCLIB' };
      }
    }
  }

  // 3) Optional web-server fallback (works on web preview; silently skipped inside standalone APK)
  if (params.allowServerAiFallback && typeof window !== 'undefined' && !/^https?:\/\/localhost(?::|$)/i.test(window.location.origin)) {
    try {
      const res = await fetch('/api/lyrics/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle || params.title,
          artist: cleanArtist || params.artist,
          album: params.album || '',
          genre: params.genre || 'Music',
          mood: params.mood || 'calme',
          duration,
          bpm: params.bpm || 84,
          allowGenerate: true,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          syncedLyrics?: string | null;
          plainLyrics?: string | null;
          lines?: LyricLine[];
          providerLabel?: string;
        };
        const lines = data.lines?.length
          ? data.lines
          : data.syncedLyrics
          ? parseLrc(data.syncedLyrics)
          : data.plainLyrics
          ? normalizePlainLyrics(data.plainLyrics, duration)
          : [];
        if (lines.length > 0) {
          return {
            lines,
            synced: Boolean(data.syncedLyrics || data.lines?.length),
            providerLabel: data.providerLabel || 'En ligne',
          };
        }
      }
    } catch {
      // Standalone APK has no local Express backend; fail quietly
    }
  }

  return null;
}

/**
 * Fetches album artwork directly from iTunes Search API (works on both APK and web).
 */
export async function suggestArtworkOnline(title: string, artist: string): Promise<string | null> {
  const cleanTitle = cleanQueryText(title);
  const cleanArtist = isUsableArtist(artist) ? cleanQueryText(artist) : '';
  const term = `${cleanArtist} ${cleanTitle}`.trim();
  if (term.length < 2) return null;

  const data = await fetchJsonWithTimeout<{
    results?: Array<{ artworkUrl100?: string }>;
  }>(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&limit=1`, 5000);
  const raw = data?.results?.[0]?.artworkUrl100;
  return raw ? raw.replace('100x100bb', '600x600bb') : null;
}
