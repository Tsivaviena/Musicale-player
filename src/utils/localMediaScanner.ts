import type { Track, TrackMood } from '../types/music';
import { extractTrackMetaFromFilename } from './smartPlaylist';

export interface NativeMediaItem {
  id: string;
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  duration?: number; // seconds
  filePath?: string;
  contentUri?: string;
  dateAdded?: number; // ms
  artworkDataUrl?: string | null;
}

interface TucanaMediaPluginBridge {
  checkPermissions: () => Promise<{ media?: string }>;
  requestMediaPermission: () => Promise<{ granted: boolean }>;
  scanAudioFiles: () => Promise<{ tracks: NativeMediaItem[]; granted?: boolean }>;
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

export function isNativeAndroidMediaAvailable(): boolean {
  const cap = getCapacitor();
  return Boolean(
    cap?.isNativePlatform?.() && typeof cap.Plugins?.TucanaMedia?.scanAudioFiles === 'function'
  );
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

  const fallbackMeta = rawPath
    ? extractTrackMetaFromFilename(rawPath.split('/').pop() || 'Piste audio')
    : { title: 'Piste locale', artist: 'Artiste inconnu' };

  const title =
    item.title && item.title.trim() && item.title !== '<unknown>'
      ? item.title.trim()
      : fallbackMeta.title;
  const artist =
    item.artist && item.artist.trim() && item.artist !== '<unknown>'
      ? item.artist.trim()
      : fallbackMeta.artist;
  const album =
    item.album && item.album.trim() && item.album !== '<unknown>'
      ? item.album.trim()
      : 'Bibliothèque locale';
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
}> {
  const cap = getCapacitor();
  const plugin = cap?.Plugins?.TucanaMedia;
  if (!cap?.isNativePlatform?.() || !plugin) {
    return { status: 'web-mode', tracks: [] };
  }

  try {
    if (requestPermission) {
      const perm = await plugin.requestMediaPermission();
      if (!perm.granted) {
        return { status: 'permission-required', tracks: [] };
      }
    }

    const result = await plugin.scanAudioFiles();
    if (result.granted === false) {
      return { status: 'permission-required', tracks: [] };
    }

    const tracks = (result.tracks || [])
      .map(mapNativeItemToTrack)
      .filter((t): t is Track => Boolean(t));

    return { status: 'ready', tracks };
  } catch {
    return { status: 'permission-required', tracks: [] };
  }
}
