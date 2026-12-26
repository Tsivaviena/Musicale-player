import type { LyricsData, Track, TrackMood } from '../types/music';
import { normalizePlainLyrics, parseLrc } from './lyricsEngine';
import { extractTrackMetaFromFilename } from './smartPlaylist';

export interface NativeMediaItem {
  id: string;
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  duration?: number; // seconds
  filePath?: string;
  fileName?: string;
  contentUri?: string;
  dateAdded?: number; // ms
  artworkDataUrl?: string | null;
  embeddedLyrics?: string | null;
  embeddedLyricsSource?: string | null;
}

export type NativePlaybackAction =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'next'
  | 'previous'
  | 'stop'
  | 'seek';

export interface NativePlaybackStatePayload {
  title: string;
  artist: string;
  album?: string;
  isPlaying: boolean;
  durationSec?: number;
  positionSec?: number;
  playbackRate?: number;
  artworkDataUrl?: string | null;
}

interface PluginListenerHandle {
  remove: () => Promise<void>;
}

interface TucanaMediaPluginBridge {
  checkPermissions: () => Promise<{ media?: string }>;
  requestMediaPermission: () => Promise<{ granted: boolean }>;
  scanAudioFiles: () => Promise<{ tracks: NativeMediaItem[]; granted?: boolean }>;
  updatePlaybackState?: (options: NativePlaybackStatePayload) => Promise<void>;
  setStatusBarStyle?: (options: { isDark: boolean }) => Promise<void>;
  moveToBackground?: () => Promise<void>;
  addListener?: (
    eventName: 'playbackAction',
    listener: (event: { action?: NativePlaybackAction; positionSec?: number }) => void
  ) => Promise<PluginListenerHandle> | PluginListenerHandle;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    convertFileSrc?: (filePath: string) => string;
    Plugins?: {
      TucanaMedia?: TucanaMediaPluginBridge;
    };
  };
}

export type ScanStatus =
  | 'idle'
  | 'scanning'
  | 'ready'
  | 'permission-required'
  | 'web-mode';

function getCapacitor(): CapacitorWindow['Capacitor'] | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as CapacitorWindow).Capacitor;
}

export function isNativeAndroidPlatform(): boolean {
  const cap = getCapacitor();
  return Boolean(cap?.isNativePlatform?.());
}

export function isNativeAndroidMediaAvailable(): boolean {
  const cap = getCapacitor();
  return Boolean(
    cap?.isNativePlatform?.() && typeof cap.Plugins?.TucanaMedia?.scanAudioFiles === 'function'
  );
}

export function notifyNativePlaybackState(payload: NativePlaybackStatePayload): void {
  const plugin = getCapacitor()?.Plugins?.TucanaMedia;
  if (!isNativeAndroidPlatform() || typeof plugin?.updatePlaybackState !== 'function') return;
  try {
    void plugin.updatePlaybackState(payload).catch(() => {});
  } catch {
    // Ignore bridge errors on older APK builds
  }
}

export function setNativeStatusBarStyle(isDark: boolean): void {
  const plugin = getCapacitor()?.Plugins?.TucanaMedia;
  if (!isNativeAndroidPlatform() || typeof plugin?.setStatusBarStyle !== 'function') return;
  try {
    void plugin.setStatusBarStyle({ isDark }).catch(() => {});
  } catch {
    // Ignore bridge errors on older APK builds
  }
}

export function moveAppToBackground(): void {
  const plugin = getCapacitor()?.Plugins?.TucanaMedia;
  if (!isNativeAndroidPlatform() || typeof plugin?.moveToBackground !== 'function') return;
  try {
    void plugin.moveToBackground().catch(() => {});
  } catch {
    // Ignore bridge errors
  }
}

export function subscribeNativePlaybackActions(
  onAction: (action: NativePlaybackAction, positionSec?: number) => void
): () => void {
  const plugin = getCapacitor()?.Plugins?.TucanaMedia;
  if (!isNativeAndroidPlatform() || typeof plugin?.addListener !== 'function') {
    return () => {};
  }

  let disposed = false;
  let handle: PluginListenerHandle | null = null;

  try {
    const maybePromise = plugin.addListener('playbackAction', (event) => {
      if (event?.action) onAction(event.action, event.positionSec);
    });
    if (maybePromise && typeof (maybePromise as Promise<PluginListenerHandle>).then === 'function') {
      void (maybePromise as Promise<PluginListenerHandle>)
        .then((h) => {
          if (disposed) {
            void h.remove().catch(() => {});
          } else {
            handle = h;
          }
        })
        .catch(() => {});
    } else if (maybePromise && typeof (maybePromise as PluginListenerHandle).remove === 'function') {
      handle = maybePromise as PluginListenerHandle;
    }
  } catch {
    // Ignore on older APK builds without event listener support
  }

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove().catch(() => {});
      handle = null;
    }
  };
}

function stableHueFromString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 360;
}

function inferMoodFromDurationAndTitle(title: string, duration: number): TrackMood {
  const lower = title.toLowerCase();
  if (/night|nuit|nocturne|dark|sombre|lune|shadow/.test(lower)) return 'nocturne';
  if (/rain|pluie|sad|alone|hiver|winter|slow/.test(lower)) return 'melancolique';
  if (/sun|light|matin|morning|summer|dance|joy|ciel/.test(lower)) return 'lumineux';
  if (/focus|study|piano|lofi|ambient|calm|calme/.test(lower)) return 'concentre';
  return duration > 250 ? 'doux' : 'calme';
}

function buildEnergyEnvelope(seed: string): number[] {
  const base = stableHueFromString(seed) / 360;
  return Array.from({ length: 32 }, (_, i) => {
    const wave = 0.5 + 0.34 * Math.sin(i * 0.42 + base * Math.PI * 2);
    const pulse = 0.14 * Math.cos(i * 1.15 + base * 5);
    return Number(Math.max(0.18, Math.min(0.95, wave + pulse)).toFixed(2));
  });
}

function mapNativeItemToTrack(item: NativeMediaItem): Track | null {
  const cap = getCapacitor();
  const rawPath = item.filePath || '';
  const audioUrl =
    rawPath && cap?.convertFileSrc
      ? cap.convertFileSrc(rawPath)
      : item.contentUri || '';

  if (!audioUrl) return null;

  const fileName =
    (item.fileName && item.fileName.trim()) ||
    (rawPath ? rawPath.split('/').pop() || '' : '');

  const fallbackMeta = fileName
    ? extractTrackMetaFromFilename(fileName)
    : { title: 'Piste locale', artist: 'Artiste inconnu' };

  const rawTitle =
    item.title && item.title.trim() && item.title !== '<unknown>'
      ? item.title.trim()
      : '';
  const isGenericTitle = /^(track\s*\d+|piste\s*\d+|audio|unknown|aud[-_]|recording)/i.test(rawTitle);
  const looksLikeFilename = rawTitle.includes('_') || /\.(mp3|flac|m4a|wav|ogg)$/i.test(rawTitle);
  const title =
    rawTitle && !isGenericTitle
      ? looksLikeFilename
        ? extractTrackMetaFromFilename(rawTitle).title
        : rawTitle
      : fallbackMeta.title;
  const artist =
    item.artist && item.artist.trim() && item.artist !== '<unknown>'
      ? item.artist.trim()
      : fallbackMeta.artist;
  const rawAlbum =
    item.album && item.album.trim() && item.album !== '<unknown>'
      ? item.album.trim()
      : 'Bibliothèque locale';
  const album = /^music$/i.test(rawAlbum) ? 'Bibliothèque locale' : rawAlbum;
  const duration = Math.max(10, Math.round(item.duration || 180));
  const seed = `${title}-${artist}-${item.id}`;
  const hue = stableHueFromString(seed);
  const bpm = 78 + (hue % 46);

  return {
    id: `device-${item.id}`,
    title,
    artist,
    album,
    year: item.year && item.year > 1950 ? item.year : new Date().getFullYear(),
    genre: 'Local',
    mood: inferMoodFromDurationAndTitle(title, duration),
    bpm,
    duration,
    artworkUrl: item.artworkDataUrl ?? null,
    fallbackHue: hue,
    audioUrl,
    ...(fileName ? { fileName } : {}),
    isLocalImport: true,
    favorite: false,
    playCount: 0,
    lastPlayedAt: item.dateAdded || Date.now(),
    addedAt: item.dateAdded || Date.now(),
    energyEnvelope: buildEnergyEnvelope(seed),
  };
}

export async function scanDeviceAudioLibrary(requestPermission: boolean): Promise<{
  status: ScanStatus;
  tracks: Track[];
  embeddedLyricsMap: Record<string, LyricsData>;
}> {
  const cap = getCapacitor();
  const plugin = cap?.Plugins?.TucanaMedia;
  if (!cap?.isNativePlatform?.() || !plugin) {
    return { status: 'web-mode', tracks: [], embeddedLyricsMap: {} };
  }

  try {
    if (requestPermission) {
      const perm = await plugin.requestMediaPermission();
      if (!perm.granted) {
        return { status: 'permission-required', tracks: [], embeddedLyricsMap: {} };
      }
    }

    const result = await plugin.scanAudioFiles();
    if (result.granted === false) {
      return { status: 'permission-required', tracks: [], embeddedLyricsMap: {} };
    }

    const tracks: Track[] = [];
    const embeddedLyricsMap: Record<string, LyricsData> = {};

    for (const item of result.tracks || []) {
      const mapped = mapNativeItemToTrack(item);
      if (!mapped) continue;
      tracks.push(mapped);

      if (item.embeddedLyrics && item.embeddedLyrics.trim()) {
        const parsed = parseLrc(item.embeddedLyrics);
        const lines =
          parsed.length > 0
            ? parsed
            : normalizePlainLyrics(item.embeddedLyrics, mapped.duration);
        if (lines.length > 0) {
          embeddedLyricsMap[mapped.id] = {
            trackId: mapped.id,
            source: 'imported',
            synced: parsed.length > 0,
            lines,
            updatedAt: Date.now(),
            providerLabel: item.embeddedLyricsSource || 'Paroles locales',
          };
        }
      }
    }

    return { status: 'ready', tracks, embeddedLyricsMap };
  } catch {
    return { status: 'permission-required', tracks: [], embeddedLyricsMap: {} };
  }
}
