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

export interface CanonicalTrackHint {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  artworkUrl?: string | null;
}

export interface OnlineLyricsResult {
  lines: LyricLine[];
  synced: boolean;
  providerLabel: string;
  resolvedArtworkUrl?: string | null;
}

const NOISE_PATTERNS: RegExp[] = [
  /\.(mp3|flac|wav|m4a|ogg|aac|opus|wma|webm)$/i,
  /^\s*\d{1,3}\s*[-._)]\s*/,
  /\(\s*(official|officiel|music|lyric|lyrics|paroles|audio|video|hd|hq|4k|visualizer|remaster(?:ed)?|live|acoustic|version|clip|full|320\s*kbps|128\s*kbps|explicit|clean)[^)]*\)/gi,
  /\[\s*(official|officiel|music|lyric|lyrics|paroles|audio|video|hd|hq|4k|visualizer|remaster(?:ed)?|live|acoustic|version|clip|full|320\s*kbps|128\s*kbps|[a-zA-Z0-9_-]{11})[^\]]*\]/gi,
  /\s*[|｜]\s*(official|officiel|music|lyric|lyrics|video|audio|hd|4k).*$/gi,
  /\b(y2mate|yt1s|yt5s|snaptube|savefrom|mp3juices|mp3download|320kbps|128kbps|vevo)\b/gi,
  /\bwww\.[a-z0-9-]+\.[a-z]{2,}\b/gi,
  /\s+(feat\.?|ft\.?|featuring|prod\.?\s*by)\s+[^([\]]+$/gi,
];

const UNKNOWN_ARTIST_TOKENS = new Set([
  '',
  'unknown',
  '<unknown>',
  'artiste inconnu',
  'unknown artist',
  'local',
  'various artists',
  'va',
]);

const GENERIC_ALBUM_TOKENS = new Set([
  '',
  'music',
  'download',
  'downloads',
  'whatsapp audio',
  'bluetooth',
  'bibliothèque locale',
  'import local',
  '<unknown>',
]);

/**
 * Cleans real-world phone MP3 titles & filenames for accurate lyrics matching.
 * Preserves Unicode letters across all languages (Latin, Malagasy, CJK, Arabic, Cyrillic).
 */
export function cleanQueryText(raw: string): string {
  if (!raw) return '';
  let text = raw.replace(/[_]+/g, ' ');
  for (const pattern of NOISE_PATTERNS) {
    text = text.replace(pattern, ' ');
  }
  return text
    .replace(/\s*[-–—]{2,}\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .replace(/^[-–—\s]+|[-–—\s]+$/g, '')
    .trim();
}

export function isUsableArtist(artist: string): boolean {
  return !UNKNOWN_ARTIST_TOKENS.has(artist.trim().toLowerCase());
}

export function isUsableAlbum(album?: string): boolean {
  if (!album) return false;
  return !GENERIC_ALBUM_TOKENS.has(album.trim().toLowerCase());
}

/**
 * Extracts potential (artist, title) pair from a raw filename or title containing a dash separator.
 */
export function parseArtistTitleFromText(raw: string): { artist: string; title: string } {
  const cleaned = cleanQueryText(raw);
  const parts = cleaned.split(/\s+[-–—]\s+/);
  if (parts.length >= 2 && parts[0].length >= 2 && parts[1].length >= 2) {
    return {
      artist: parts[0].trim(),
      title: parts.slice(1).join(' - ').trim(),
    };
  }
  return { artist: '', title: cleaned };
}

/**
 * Builds prioritized search queries from tags, filename, or a manual query override.
 */
export function buildSearchQueries(
  title: string,
  artist: string,
  fileName?: string,
  customQuery?: string
): string[] {
  const queries: string[] = [];
  const pushUnique = (q: string) => {
    const norm = cleanQueryText(q);
    if (norm.length >= 2 && !queries.some((existing) => existing.toLowerCase() === norm.toLowerCase())) {
      queries.push(norm);
    }
  };

  if (customQuery && customQuery.trim()) {
    pushUnique(customQuery);
    const parsed = parseArtistTitleFromText(customQuery);
    if (parsed.artist && parsed.title) {
      pushUnique(`${parsed.artist} ${parsed.title}`);
      pushUnique(`${parsed.title} ${parsed.artist}`);
      pushUnique(parsed.title);
    }
    return queries;
  }

  const cleanTitle = cleanQueryText(title);
  const cleanArtist = isUsableArtist(artist) ? cleanQueryText(artist) : '';

  if (cleanArtist && cleanTitle) {
    pushUnique(`${cleanArtist} ${cleanTitle}`);
    pushUnique(`${cleanTitle} ${cleanArtist}`);
  }

  if (fileName) {
    const parsedFile = parseArtistTitleFromText(fileName);
    if (parsedFile.artist && parsedFile.title) {
      pushUnique(`${parsedFile.artist} ${parsedFile.title}`);
      pushUnique(`${parsedFile.title} ${parsedFile.artist}`);
      pushUnique(parsedFile.title);
    } else if (parsedFile.title) {
      pushUnique(parsedFile.title);
    }
  }

  if (cleanTitle) {
    const parsedTitle = parseArtistTitleFromText(cleanTitle);
    if (parsedTitle.artist && parsedTitle.title) {
      pushUnique(`${parsedTitle.artist} ${parsedTitle.title}`);
      pushUnique(parsedTitle.title);
    }
    pushUnique(cleanTitle);
  }

  return queries.slice(0, 6);
}

/**
 * Builds the default editable query shown inside the Lyrics search input.
 */
export function buildDefaultSearchQuery(title: string, artist: string, fileName?: string): string {
  const cleanTitle = cleanQueryText(title);
  const cleanArtist = isUsableArtist(artist) ? cleanQueryText(artist) : '';
  if (cleanArtist && cleanTitle) {
    return `${cleanArtist} - ${cleanTitle}`;
  }
  if (fileName) {
    const parsed = parseArtistTitleFromText(fileName);
    if (parsed.artist && parsed.title) return `${parsed.artist} - ${parsed.title}`;
    if (parsed.title) return parsed.title;
  }
  return cleanTitle || cleanQueryText(fileName || '');
}

/**
 * Builds a direct Google lyrics search URL as an honest external fallback for rare/local songs.
 */
export function buildGoogleLyricsUrl(
  title: string,
  artist: string,
  fileName?: string,
  customQuery?: string
): string {
  const base =
    customQuery && customQuery.trim()
      ? customQuery.trim()
      : buildDefaultSearchQuery(title, artist, fileName);
  return `https://www.google.com/search?q=${encodeURIComponent(`${base} paroles lyrics`)}`;
}

/**
 * Builds a direct Genius search URL so users can inspect or copy annotated lyrics in one tap.
 */
export function buildGeniusLyricsUrl(
  title: string,
  artist: string,
  fileName?: string,
  customQuery?: string
): string {
  const base =
    customQuery && customQuery.trim()
      ? customQuery.trim()
      : buildDefaultSearchQuery(title, artist, fileName);
  return `https://genius.com/search?q=${encodeURIComponent(base)}`;
}

/**
 * Builds a direct Paroles.net song URL (or Google site search when artist is unknown).
 */
export function buildParolesNetUrl(
  title: string,
  artist: string,
  fileName?: string,
  customQuery?: string
): string {
  const slugify = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const query = customQuery?.trim();
  const parsed = query
    ? parseArtistTitleFromText(query)
    : isUsableArtist(artist)
    ? { artist: cleanQueryText(artist), title: cleanQueryText(title) }
    : parseArtistTitleFromText(fileName || title);

  const aSlug = slugify(parsed.artist);
  const tSlug = slugify(parsed.title);
  if (aSlug && tSlug) {
    return `https://www.paroles.net/${aSlug}/paroles-${tSlug}`;
  }
  const base = query || buildDefaultSearchQuery(title, artist, fileName);
  return `https://www.google.com/search?q=${encodeURIComponent(`site:paroles.net ${base}`)}`;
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
  const artistTokens = isUsableArtist(artist)
    ? new Set(tokenize(cleanQueryText(artist)))
    : new Set<string>();

  let best: LrcLibCandidate | null = null;
  let bestScore = -Infinity;

  for (const item of candidates) {
    const hasSynced = Boolean(item.syncedLyrics && item.syncedLyrics.trim().length > 0);
    const hasPlain = Boolean(item.plainLyrics && item.plainLyrics.trim().length > 0);
    if (!hasSynced && !hasPlain) continue;

    let score = hasSynced ? 38 : 12;

    const itemTitleTokens = tokenize(cleanQueryText(item.trackName || ''));
    const itemArtistTokens = tokenize(cleanQueryText(item.artistName || ''));

    let titleHits = 0;
    for (const tok of itemTitleTokens) {
      if (titleTokens.has(tok)) titleHits++;
    }
    const titleRatio = titleTokens.size > 0 ? titleHits / titleTokens.size : 0;
    score += titleRatio * 52;

    // Require meaningful title overlap when we have enough title tokens
    if (titleTokens.size > 0 && titleHits === 0) {
      score -= 40;
    }

    if (artistTokens.size > 0) {
      let artistHits = 0;
      for (const tok of itemArtistTokens) {
        if (artistTokens.has(tok)) artistHits++;
      }
      score += (artistHits / artistTokens.size) * 32;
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

  // Reject poor matches so we never display lyrics from an unrelated song
  if (best && titleTokens.size > 0 && bestScore < 26) {
    return null;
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

function toResultFromLrcCandidate(
  candidate: LrcLibCandidate,
  duration: number,
  artworkUrl?: string | null
): OnlineLyricsResult | null {
  if (candidate.syncedLyrics?.trim()) {
    const parsed = parseLrc(candidate.syncedLyrics);
    if (parsed.length > 0) {
      return {
        lines: parsed,
        synced: true,
        providerLabel: 'LRCLIB · Synchronisé',
        resolvedArtworkUrl: artworkUrl ?? null,
      };
    }
  }
  if (candidate.plainLyrics?.trim()) {
    const lines = normalizePlainLyrics(candidate.plainLyrics, duration);
    if (lines.length > 0) {
      return {
        lines,
        synced: false,
        providerLabel: 'LRCLIB',
        resolvedArtworkUrl: artworkUrl ?? null,
      };
    }
  }
  return null;
}

async function queryLrcLibExactAndStructured(
  title: string,
  artist: string,
  album: string | undefined,
  duration: number
): Promise<OnlineLyricsResult | null> {
  const cleanTitle = cleanQueryText(title);
  const cleanArtist = isUsableArtist(artist) ? cleanQueryText(artist) : '';
  if (!cleanTitle) return null;

  if (cleanArtist) {
    const exactParams = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (isUsableAlbum(album)) exactParams.set('album_name', album as string);
    if (duration > 15) exactParams.set('duration', String(duration));

    const exact = await fetchJsonWithTimeout<LrcLibCandidate>(
      `https://lrclib.net/api/get?${exactParams.toString()}`
    );
    if (exact) {
      const converted = toResultFromLrcCandidate(exact, duration);
      if (converted) return converted;
    }

    const structParams = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    const structList = await fetchJsonWithTimeout<LrcLibCandidate[]>(
      `https://lrclib.net/api/search?${structParams.toString()}`
    );
    if (Array.isArray(structList) && structList.length > 0) {
      const best = pickBestLrcLibCandidate(structList, cleanTitle, cleanArtist, duration);
      if (best) {
        const converted = toResultFromLrcCandidate(best, duration);
        if (converted) return converted;
      }
    }
  }
  return null;
}

async function resolveCanonicalTrackViaItunes(
  query: string,
  expectedDuration: number
): Promise<CanonicalTrackHint | null> {
  if (!query || query.trim().length < 2) return null;
  const data = await fetchJsonWithTimeout<{
    results?: Array<{
      trackName?: string;
      artistName?: string;
      collectionName?: string;
      trackTimeMillis?: number;
      artworkUrl100?: string;
    }>;
  }>(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=5`, 5500);

  const results = data?.results;
  if (!Array.isArray(results) || results.length === 0) return null;

  const qTokens = new Set(tokenize(query));
  let best: CanonicalTrackHint | null = null;
  let bestScore = -Infinity;

  for (const r of results) {
    if (!r.trackName || !r.artistName) continue;
    const combinedTokens = tokenize(`${r.artistName} ${r.trackName}`);
    let hits = 0;
    for (const t of new Set(combinedTokens)) {
      if (qTokens.has(t)) hits++;
    }
    let score = qTokens.size > 0 ? (hits / qTokens.size) * 70 : 0;
    const durSec = r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : undefined;
    if (expectedDuration > 15 && durSec) {
      const diff = Math.abs(durSec - expectedDuration);
      if (diff <= 5) score += 25;
      else if (diff <= 15) score += 12;
      else if (diff > 40) score -= 18;
    }
    if (score > bestScore) {
      bestScore = score;
      best = {
        title: cleanQueryText(r.trackName),
        artist: r.artistName.split(/\s*[&,]\s*/)[0].trim(),
        album: r.collectionName,
        duration: durSec,
        artworkUrl: r.artworkUrl100 ? r.artworkUrl100.replace('100x100bb', '600x600bb') : null,
      };
    }
  }

  return bestScore >= 24 ? best : null;
}

/**
 * Resolves exact artist/title/artwork via api.lyrics.ovh/suggest (Deezer catalog, CORS ACAO: *).
 * Strong for French, African, and Malagasy tracks that may be formatted inconsistently locally.
 */
async function resolveCanonicalViaLyricsOvhSuggest(
  query: string,
  expectedDuration: number
): Promise<CanonicalTrackHint | null> {
  if (!query || query.trim().length < 2) return null;
  const data = await fetchJsonWithTimeout<{
    data?: Array<{
      title?: string;
      duration?: number;
      artist?: { name?: string };
      album?: { title?: string; cover_big?: string; cover_medium?: string };
    }>;
  }>(`https://api.lyrics.ovh/suggest/${encodeURIComponent(query)}`, 5200);

  const results = data?.data;
  if (!Array.isArray(results) || results.length === 0) return null;

  const qTokens = new Set(tokenize(query));
  let best: CanonicalTrackHint | null = null;
  let bestScore = -Infinity;

  for (const r of results.slice(0, 6)) {
    const artistName = r.artist?.name?.trim() || '';
    const trackName = r.title?.trim() || '';
    if (!artistName || !trackName) continue;

    const combinedTokens = tokenize(`${artistName} ${trackName}`);
    let hits = 0;
    for (const tok of new Set(combinedTokens)) {
      if (qTokens.has(tok)) hits++;
    }
    let score = qTokens.size > 0 ? (hits / qTokens.size) * 72 : 0;
    if (expectedDuration > 15 && typeof r.duration === 'number' && r.duration > 15) {
      const diff = Math.abs(r.duration - expectedDuration);
      if (diff <= 5) score += 22;
      else if (diff <= 15) score += 10;
      else if (diff > 45) score -= 16;
    }

    if (score > bestScore) {
      bestScore = score;
      best = {
        title: cleanQueryText(trackName),
        artist: artistName,
        album: r.album?.title,
        duration: r.duration,
        artworkUrl: r.album?.cover_big || r.album?.cover_medium || null,
      };
    }
  }

  return bestScore >= 24 ? best : null;
}

async function fetchFromLyricsOvh(
  artist: string,
  title: string,
  duration: number,
  artworkUrl?: string | null
): Promise<OnlineLyricsResult | null> {
  const cleanArtist = isUsableArtist(artist) ? cleanQueryText(artist) : '';
  const cleanTitle = cleanQueryText(title);
  if (!cleanArtist || !cleanTitle) return null;

  const data = await fetchJsonWithTimeout<{ lyrics?: string }>(
    `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`,
    6000
  );
  if (!data?.lyrics?.trim()) return null;

  // Strip common "Paroles de la chanson ..." first-line banner added by lyrics.ovh
  const cleaned = data.lyrics
    .replace(/^paroles de la chanson[^\n]*\n+/i, '')
    .trim();
  const lines = normalizePlainLyrics(cleaned, duration);
  if (lines.length === 0) return null;

  return {
    lines,
    synced: false,
    providerLabel: 'Lyrics.ovh',
    resolvedArtworkUrl: artworkUrl ?? null,
  };
}

/**
 * Multi-source online lyrics search working directly inside the standalone Android APK (CORS ACAO: *)
 * and web preview:
 *   1. LRCLIB exact + structured search (from tags & filename)
 *   2. LRCLIB fuzzy multi-variant search (including cleaned filename / manual query)
 *   3. iTunes canonical metadata lookup -> re-query LRCLIB (unlocks synced LRC from messy tags!)
 *   4. Lyrics.ovh plain lyrics fallback (using both original & canonical artist/title)
 *   5. Web backend proxy fallback when hosted on Express
 */
export async function searchLyricsOnline(params: {
  title: string;
  artist: string;
  album?: string;
  fileName?: string;
  customQuery?: string;
  genre?: string;
  mood?: string;
  duration: number;
  bpm?: number;
  allowServerAiFallback: boolean;
}): Promise<OnlineLyricsResult | null> {
  const duration = Math.max(15, Math.round(params.duration || 180));
  const cleanTitle = cleanQueryText(params.title);
  const cleanArtist = isUsableArtist(params.artist) ? cleanQueryText(params.artist) : '';

  const artistTitlePairs: Array<{ artist: string; title: string }> = [];
  const pushPair = (artist: string, title: string) => {
    const a = isUsableArtist(artist) ? cleanQueryText(artist) : '';
    const t = cleanQueryText(title);
    if (!t) return;
    if (!artistTitlePairs.some((p) => p.artist.toLowerCase() === a.toLowerCase() && p.title.toLowerCase() === t.toLowerCase())) {
      artistTitlePairs.push({ artist: a, title: t });
    }
  };

  if (params.customQuery?.trim()) {
    const parsed = parseArtistTitleFromText(params.customQuery);
    if (parsed.artist && parsed.title) {
      pushPair(parsed.artist, parsed.title);
    } else {
      pushPair('', parsed.title);
    }
  } else {
    if (cleanArtist && cleanTitle) pushPair(cleanArtist, cleanTitle);
    if (params.fileName) {
      const parsedFile = parseArtistTitleFromText(params.fileName);
      if (parsedFile.artist && parsedFile.title) {
        pushPair(parsedFile.artist, parsedFile.title);
      }
    }
    const parsedTitle = parseArtistTitleFromText(cleanTitle);
    if (parsedTitle.artist && parsedTitle.title) {
      pushPair(parsedTitle.artist, parsedTitle.title);
    }
  }

  // 1) Exact + structured LRCLIB matches
  for (const pair of artistTitlePairs) {
    if (!pair.artist) continue;
    const hit = await queryLrcLibExactAndStructured(
      pair.title,
      pair.artist,
      params.customQuery?.trim() ? undefined : params.album,
      duration
    );
    if (hit) return hit;
  }

  // 2) Fuzzy multi-variant LRCLIB search
  const queries = buildSearchQueries(params.title, params.artist, params.fileName, params.customQuery);
  const scoreTitle = params.customQuery
    ? parseArtistTitleFromText(params.customQuery).title
    : artistTitlePairs[0]?.title || cleanTitle;
  const scoreArtist = params.customQuery
    ? parseArtistTitleFromText(params.customQuery).artist
    : artistTitlePairs[0]?.artist || cleanArtist;

  for (const q of queries) {
    const list = await fetchJsonWithTimeout<LrcLibCandidate[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`
    );
    if (!Array.isArray(list) || list.length === 0) continue;

    const best = pickBestLrcLibCandidate(list, scoreTitle || q, scoreArtist, duration);
    if (best) {
      const converted = toResultFromLrcCandidate(best, duration);
      if (converted) return converted;
    }
  }

  // 3) Resolve canonical artist/title via Deezer (Lyrics.ovh suggest) & iTunes Search API
  const canonicalSeed = queries[0] || buildDefaultSearchQuery(params.title, params.artist, params.fileName);
  const [ovhCanonicalHint, itunesCanonicalHint] = await Promise.all([
    resolveCanonicalViaLyricsOvhSuggest(canonicalSeed, duration),
    resolveCanonicalTrackViaItunes(canonicalSeed, duration),
  ]);
  const canonicalCandidates: CanonicalTrackHint[] = [];
  for (const hint of [ovhCanonicalHint, itunesCanonicalHint]) {
    if (!hint) continue;
    const dup = canonicalCandidates.some(
      (c) => c.artist.toLowerCase() === hint.artist.toLowerCase() && c.title.toLowerCase() === hint.title.toLowerCase()
    );
    if (!dup) canonicalCandidates.push(hint);
  }

  for (const canonical of canonicalCandidates) {
    const lrcCanonical = await queryLrcLibExactAndStructured(
      canonical.title,
      canonical.artist,
      canonical.album,
      canonical.duration || duration
    );
    if (lrcCanonical) {
      return { ...lrcCanonical, resolvedArtworkUrl: canonical.artworkUrl };
    }

    const fuzzyCanonical = await fetchJsonWithTimeout<LrcLibCandidate[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${canonical.artist} ${canonical.title}`)}`
    );
    if (Array.isArray(fuzzyCanonical) && fuzzyCanonical.length > 0) {
      const best = pickBestLrcLibCandidate(
        fuzzyCanonical,
        canonical.title,
        canonical.artist,
        canonical.duration || duration
      );
      if (best) {
        const converted = toResultFromLrcCandidate(best, duration, canonical.artworkUrl);
        if (converted) return converted;
      }
    }

    // Try lyrics.ovh with canonical artist/title
    const ovhCanonical = await fetchFromLyricsOvh(
      canonical.artist,
      canonical.title,
      duration,
      canonical.artworkUrl
    );
    if (ovhCanonical) return ovhCanonical;
  }

  // 4) Try Lyrics.ovh with direct artist/title pairs (covers songs absent from LRCLIB)
  for (const pair of artistTitlePairs) {
    if (!pair.artist) continue;
    const ovhHit = await fetchFromLyricsOvh(pair.artist, pair.title, duration);
    if (ovhHit) return ovhHit;
  }

  // 5) Optional web-server fallback (works on web preview; silently skipped inside standalone APK)
  if (
    params.allowServerAiFallback &&
    typeof window !== 'undefined' &&
    !/^https?:\/\/localhost(?::|$)/i.test(window.location.origin)
  ) {
    try {
      const res = await fetch('/api/lyrics/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: params.customQuery?.trim() || cleanTitle || params.title,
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
