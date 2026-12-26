export type ThemeMode = 'system' | 'light' | 'dark';

export type LyricsMode = 'auto' | 'online' | 'offline';

export type LyricsDisplayStyle = 'karaoke' | 'text';

export type RhythmIntensity = 'subtle' | 'balanced' | 'expressive';

export type RepeatMode = 'off' | 'all' | 'one';

export type NavTab = 'home' | 'library' | 'playlists' | 'settings';

export type SortField = 'recent' | 'title' | 'artist' | 'plays' | 'duration';

export type AudioProfile = 'studio' | 'warm' | 'clear' | 'bass' | 'night';

export type TrackMood =
  | 'calme'
  | 'nocturne'
  | 'lumineux'
  | 'concentre'
  | 'melancolique'
  | 'doux';

export type LyricsSource = 'cached' | 'online' | 'offline-ai' | 'imported' | 'none';

export interface LyricLine {
  time: number; // seconds
  text: string;
  section?: string;
}

export interface LyricsData {
  trackId: string;
  source: LyricsSource;
  synced: boolean;
  lines: LyricLine[];
  updatedAt: number;
  providerLabel?: string;
}

export interface SynthRecipe {
  rootMidi: number;
  scaleIntervals: number[];
  progression: number[][];
  padCutoff: number;
  pulseStrength: number;
  arpeggioRate: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  mood: TrackMood;
  bpm: number;
  duration: number; // seconds
  artworkUrl: string | null;
  fallbackHue: number; // desaturated tonal fallback hue
  audioUrl?: string; // blob URL for user-imported tracks
  fileName?: string; // original file name for smart metadata & lyrics matching
  isLocalImport?: boolean;
  favorite: boolean;
  playCount: number;
  lastPlayedAt: number;
  addedAt: number;
  energyEnvelope?: number[];
  synth?: SynthRecipe;
  lyricsSourceHint?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  isSmart: boolean;
  smartRule?: string;
  createdAt: number;
  updatedAt: number;
  coverUrl?: string | null;
}

export interface AppSettings {
  theme: ThemeMode;
  lyricsEnabled: boolean;
  lyricsMode: LyricsMode;
  lyricsDisplayStyle: LyricsDisplayStyle;
  lyricsOffsetSec: number;
  rhythmIntensity: RhythmIntensity;
  autoArtwork: boolean;
  dynamicIslandEnabled: boolean;
  systemNotificationsEnabled: boolean;
  fluidTransitions: boolean;
  audioProfile: AudioProfile;
  playbackRate: number;
  crossfadeEnabled: boolean;
}

export interface AudioMetrics {
  energy: number; // 0..1 overall RMS
  bass: number; // 0..1 low frequency energy
  mid: number; // 0..1 mid frequency energy
  treble: number; // 0..1 high frequency energy
  beatPulse: number; // 0..1 smoothed beat transient
  bars: number[]; // 16 normalized spectrum bars
}
