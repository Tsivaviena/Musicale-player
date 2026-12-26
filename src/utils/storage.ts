import { SEED_LYRICS, SEED_TRACKS } from '../data/seedTracks';
import type { AppSettings, LyricsData, Playlist, Track } from '../types/music';

const KEYS = {
  settings: 'tucana_settings_v1',
  trackMeta: 'tucana_track_meta_v1',
  playlists: 'tucana_custom_playlists_v1',
  lyrics: 'tucana_lyrics_cache_v1',
  lastTrackId: 'tucana_last_track_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  lyricsEnabled: true,
  lyricsMode: 'auto',
  lyricsDisplayStyle: 'karaoke',
  lyricsOffsetSec: 0,
  rhythmIntensity: 'balanced',
  autoArtwork: true,
  dynamicIslandEnabled: true,
  systemNotificationsEnabled: true,
  fluidTransitions: true,
  audioProfile: 'studio',
  playbackRate: 1,
  crossfadeEnabled: true,
};

interface TrackMetaOverride {
  favorite?: boolean;
  playCount?: number;
  lastPlayedAt?: number;
  artworkUrl?: string | null;
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadTracksWithMeta(): Track[] {
  try {
    const raw = localStorage.getItem(KEYS.trackMeta);
    if (!raw) return SEED_TRACKS;
    const overrides = JSON.parse(raw) as Record<string, TrackMetaOverride>;
    return SEED_TRACKS.map((track) => {
      const ov = overrides[track.id];
      return ov ? { ...track, ...ov } : track;
    });
  } catch {
    return SEED_TRACKS;
  }
}

export function saveTrackMeta(tracks: Track[]) {
  try {
    const overrides: Record<string, TrackMetaOverride> = {};
    for (const t of tracks) {
      if (t.isLocalImport) continue;
      overrides[t.id] = {
        favorite: t.favorite,
        playCount: t.playCount,
        lastPlayedAt: t.lastPlayedAt,
      };
    }
    localStorage.setItem(KEYS.trackMeta, JSON.stringify(overrides));
  } catch {
    // Ignore quota issues
  }
}

export function loadCustomPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(KEYS.playlists);
    if (!raw) {
      const now = Date.now();
      return [
        {
          id: 'pl-matin-calme',
          name: 'Matin calme',
          description: 'Sélection personnelle pour démarrer en douceur',
          trackIds: ['track-brume-nord', 'track-horizon-pale', 'track-atelier-gris'],
          isSmart: false,
          createdAt: now,
          updatedAt: now,
        },
      ];
    }
    const parsed = JSON.parse(raw) as Playlist[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPlaylists(playlists: Playlist[]) {
  try {
    localStorage.setItem(KEYS.playlists, JSON.stringify(playlists));
  } catch {
    // Ignore quota issues
  }
}

export function loadLyricsCache(): Record<string, LyricsData> {
  try {
    const raw = localStorage.getItem(KEYS.lyrics);
    if (!raw) return { ...SEED_LYRICS };
    const cached = JSON.parse(raw) as Record<string, LyricsData>;
    return { ...SEED_LYRICS, ...cached };
  } catch {
    return { ...SEED_LYRICS };
  }
}

export function saveLyricsCache(cache: Record<string, LyricsData>) {
  try {
    localStorage.setItem(KEYS.lyrics, JSON.stringify(cache));
  } catch {
    // Ignore quota issues
  }
}

export function loadLastTrackId(): string | null {
  try {
    return localStorage.getItem(KEYS.lastTrackId);
  } catch {
    return null;
  }
}

export function saveLastTrackId(trackId: string) {
  try {
    localStorage.setItem(KEYS.lastTrackId, trackId);
  } catch {
    // Ignore
  }
}

export function resetAllLocalData() {
  try {
    Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore
  }
}
