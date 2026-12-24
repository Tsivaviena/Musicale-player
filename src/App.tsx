import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Disc3,
  Home,
  Library,
  ListMusic,
  Plus,
  Settings,
} from 'lucide-react';
import type {
  AppSettings,
  AudioMetrics,
  LyricsData,
  NavTab,
  Playlist,
  RepeatMode,
  Track,
} from './types/music';
import { audioEngine, analyzeImportedAudioFile } from './utils/audioEngine';
import { extractSoftAmbientHsl } from './utils/colorExtract';
import {
  findActiveLyricIndex,
  generateOfflineLyrics,
  normalizePlainLyrics,
  parseLrc,
} from './utils/lyricsEngine';
import {
  buildSmartPlaylists,
  extractTrackMetaFromFilename,
  generatePromptSmartPlaylist,
} from './utils/smartPlaylist';
import {
  DEFAULT_SETTINGS,
  loadCustomPlaylists,
  loadLastTrackId,
  loadLyricsCache,
  loadSettings,
  loadTracksWithMeta,
  resetAllLocalData,
  saveCustomPlaylists,
  saveLastTrackId,
  saveLyricsCache,
  saveSettings,
  saveTrackMeta,
} from './utils/storage';
import { DynamicIsland } from './components/DynamicIsland';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { PlaylistModal } from './components/PlaylistModal';
import { PlaylistsView } from './components/PlaylistsView';
import { SettingsView } from './components/SettingsView';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const EMPTY_METRICS: AudioMetrics = {
  energy: 0.04,
  bass: 0.04,
  mid: 0.04,
  treble: 0.04,
  beatPulse: 0,
  bars: new Array(16).fill(0.08),
};

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'library', label: 'Bibliothèque', icon: Library },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'settings', label: 'Paramètres', icon: Settings },
];

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [tracks, setTracks] = useState<Track[]>(() => loadTracksWithMeta());
  const [customPlaylists, setCustomPlaylists] = useState<Playlist[]>(() =>
    loadCustomPlaylists()
  );
  const [lyricsCache, setLyricsCache] = useState<Record<string, LyricsData>>(() =>
    loadLyricsCache()
  );

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [islandDismissed, setIslandDismissed] = useState(false);

  const [currentTrackId, setCurrentTrackId] = useState<string>(() => {
    const saved = loadLastTrackId();
    const loaded = loadTracksWithMeta();
    return loaded.some((t) => t.id === saved) ? (saved as string) : loaded[0]?.id ?? '';
  });
  const [queueIds, setQueueIds] = useState<string[]>(() =>
    loadTracksWithMeta().map((t) => t.id)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.78);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [metrics, setMetrics] = useState<AudioMetrics>(EMPTY_METRICS);

  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  const importInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const queueIdsRef = useRef<string[]>(queueIds);
  const tracksRef = useRef<Track[]>(tracks);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);

  const smartPlaylists = useMemo(() => buildSmartPlaylists(tracks), [tracks]);
  const allPlaylists = useMemo(
    () => [...smartPlaylists, ...customPlaylists],
    [smartPlaylists, customPlaylists]
  );

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0] ?? null,
    [tracks, currentTrackId]
  );

  const queueTracks = useMemo(
    () =>
      queueIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [queueIds, tracks]
  );

  const selectedPlaylist = useMemo(
    () => allPlaylists.find((p) => p.id === selectedPlaylistId) ?? null,
    [allPlaylists, selectedPlaylistId]
  );

  const currentLyrics = currentTrack ? lyricsCache[currentTrack.id] ?? null : null;

  const activeLyricText = useMemo(() => {
    if (!settings.lyricsEnabled || !currentLyrics?.lines.length) return null;
    const idx = findActiveLyricIndex(currentLyrics.lines, currentTime);
    return currentLyrics.lines[idx]?.text ?? null;
  }, [settings.lyricsEnabled, currentLyrics, currentTime]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
    queueIdsRef.current = queueIds;
    tracksRef.current = tracks;
    shuffleRef.current = shuffle;
    repeatRef.current = repeat;
  }, [currentTrack, queueIds, tracks, shuffle, repeat]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persistence sync
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveTrackMeta(tracks);
  }, [tracks]);

  useEffect(() => {
    saveCustomPlaylists(customPlaylists);
  }, [customPlaylists]);

  useEffect(() => {
    saveLyricsCache(lyricsCache);
  }, [lyricsCache]);

  useEffect(() => {
    if (currentTrackId) saveLastTrackId(currentTrackId);
  }, [currentTrackId]);

  // System / Light / Dark theme synchronization
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark =
        settings.theme === 'dark' || (settings.theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  // Online / offline listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // PWA install prompt
  useEffect(() => {
    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  // Soft low-saturation artwork ambient tint
  useEffect(() => {
    if (!currentTrack) return;
    void extractSoftAmbientHsl(
      settings.autoArtwork ? currentTrack.artworkUrl : null,
      currentTrack.fallbackHue
    ).then((hsl) => {
      document.documentElement.style.setProperty('--tint-ambient', hsl);
    });
  }, [currentTrack, settings.autoArtwork]);

  // Sync audio engine EQ & rate
  useEffect(() => {
    audioEngine.applyProfile(settings.audioProfile);
  }, [settings.audioProfile]);

  useEffect(() => {
    audioEngine.setPlaybackRate(settings.playbackRate);
  }, [settings.playbackRate]);

  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  // Load initial track into audio engine
  useEffect(() => {
    if (currentTrack) {
      audioEngine.loadTrack(currentTrack, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNext = useCallback(() => {
    const ids = queueIdsRef.current;
    const all = tracksRef.current;
    const active = currentTrackRef.current;
    if (!ids.length || !active) return;

    if (repeatRef.current === 'one') {
      audioEngine.seek(0);
      setCurrentTime(0);
      void audioEngine.play(active);
      return;
    }

    const currentIndex = ids.indexOf(active.id);
    let nextId: string;

    if (shuffleRef.current && ids.length > 1) {
      const candidates = ids.filter((id) => id !== active.id);
      nextId = candidates[Math.floor(Math.random() * candidates.length)];
    } else if (currentIndex >= 0 && currentIndex < ids.length - 1) {
      nextId = ids[currentIndex + 1];
    } else if (repeatRef.current === 'all') {
      nextId = ids[0];
    } else {
      audioEngine.pause();
      setIsPlaying(false);
      return;
    }

    const nextTrack = all.find((t) => t.id === nextId);
    if (!nextTrack) return;

    setLyricsError(null);
    setCurrentTrackId(nextTrack.id);
    setCurrentTime(0);
    setIslandDismissed(false);
    audioEngine.loadTrack(nextTrack, 0);
    void audioEngine.play(nextTrack);
    setIsPlaying(true);
    setTracks((prev) =>
      prev.map((t) =>
        t.id === nextTrack.id
          ? { ...t, playCount: t.playCount + 1, lastPlayedAt: Date.now() }
          : t
      )
    );
  }, []);

  const handlePrev = useCallback(() => {
    const ids = queueIdsRef.current;
    const all = tracksRef.current;
    const active = currentTrackRef.current;
    if (!ids.length || !active) return;

    if (audioEngine.getCurrentTime() > 4) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }

    const currentIndex = ids.indexOf(active.id);
    const prevIndex = currentIndex > 0 ? currentIndex - 1 : ids.length - 1;
    const prevTrack = all.find((t) => t.id === ids[prevIndex]);
    if (!prevTrack) return;

    setLyricsError(null);
    setCurrentTrackId(prevTrack.id);
    setCurrentTime(0);
    audioEngine.loadTrack(prevTrack, 0);
    void audioEngine.play(prevTrack);
    setIsPlaying(true);
  }, []);

  useEffect(() => {
    audioEngine.setOnEnded(handleNext);
    return () => audioEngine.setOnEnded(null);
  }, [handleNext]);

  // Smooth audio metrics & time ticker (~24–30Hz updates)
  useEffect(() => {
    let rafId = 0;
    let lastEmit = 0;

    const loop = (ts: number) => {
      if (isPlaying && ts - lastEmit >= 45) {
        lastEmit = ts;
        setCurrentTime(audioEngine.getCurrentTime());
        setMetrics(audioEngine.getMetrics());
      }
      rafId = window.requestAnimationFrame(loop);
    };

    if (isPlaying) {
      rafId = window.requestAnimationFrame(loop);
    } else {
      setMetrics(EMPTY_METRICS);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepMinutesLeft(null);
      return;
    }
    const tick = () => {
      const remainingMs = sleepEndAt - Date.now();
      if (remainingMs <= 0) {
        setSleepEndAt(null);
        setSleepMinutesLeft(null);
        audioEngine.pause();
        setIsPlaying(false);
        showToast('Lecture arrêtée par la minuterie');
      } else {
        setSleepMinutesLeft(Math.ceil(remainingMs / 60_000));
      }
    };
    tick();
    const id = window.setInterval(tick, 10_000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, showToast]);

  const handlePlayTrack = useCallback(
    (track: Track, newQueue?: Track[]) => {
      if (newQueue && newQueue.length > 0) {
        setQueueIds(newQueue.map((t) => t.id));
      }
      setLyricsError(null);
      setIslandDismissed(false);
      setCurrentTrackId(track.id);
      setCurrentTime(0);
      audioEngine.loadTrack(track, 0);
      void audioEngine.play(track);
      setIsPlaying(true);
      setTracks((prev) =>
        prev.map((t) =>
          t.id === track.id
            ? { ...t, playCount: t.playCount + 1, lastPlayedAt: Date.now() }
            : t
        )
      );
    },
    []
  );

  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
    } else {
      void audioEngine.play(currentTrack);
      setIsPlaying(true);
      setIslandDismissed(false);
    }
  }, [currentTrack, isPlaying]);

  const handleSeek = useCallback((seconds: number) => {
    audioEngine.seek(seconds);
    setCurrentTime(seconds);
  }, []);

  // System MediaSession API for native Android notification shade & custom ROM Dynamic Island
  useEffect(() => {
    if (!('mediaSession' in navigator) || !settings.systemNotificationsEnabled) return;
    if (!currentTrack) return;

    try {
      const artwork =
        settings.autoArtwork && currentTrack.artworkUrl
          ? [{ src: currentTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        artwork,
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        void audioEngine.play(currentTrack);
        setIsPlaying(true);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioEngine.pause();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          handleSeek(details.seekTime);
        }
      });
    } catch {
      // Ignore browsers without full MediaSession support
    }
  }, [
    currentTrack,
    isPlaying,
    settings.systemNotificationsEnabled,
    settings.autoArtwork,
    handlePrev,
    handleNext,
    handleSeek,
  ]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight') {
        handleSeek(Math.min(currentTrack?.duration ?? 0, currentTime + 5));
      } else if (e.code === 'ArrowLeft') {
        handleSeek(Math.max(0, currentTime - 5));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleSeek, currentTime, currentTrack]);

  const handleToggleFavorite = useCallback((id: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, favorite: !t.favorite } : t))
    );
  }, []);

  const handleGenerateLyricsOffline = useCallback(() => {
    if (!currentTrack) return;
    setLyricsError(null);
    const lines = generateOfflineLyrics(currentTrack, currentTrack.energyEnvelope);
    const nextData: LyricsData = {
      trackId: currentTrack.id,
      source: 'offline-ai',
      synced: true,
      lines,
      updatedAt: Date.now(),
      providerLabel: 'Moteur hors ligne Tucana',
    };
    setLyricsCache((prev) => ({ ...prev, [currentTrack.id]: nextData }));
    showToast('Paroles rythmiques générées hors ligne');
  }, [currentTrack, showToast]);

  const handleSearchLyricsOnline = useCallback(
    async (allowGenerate: boolean) => {
      if (!currentTrack) return;
      if (!isOnline) {
        setLyricsError('Connexion indisponible. Passez en création hors ligne.');
        return;
      }
      setLyricsLoading(true);
      setLyricsError(null);
      try {
        const res = await fetch('/api/lyrics/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: currentTrack.title,
            artist: currentTrack.artist,
            album: currentTrack.album,
            genre: currentTrack.genre,
            mood: currentTrack.mood,
            duration: currentTrack.duration,
            bpm: currentTrack.bpm,
            allowGenerate,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          syncedLyrics?: string | null;
          plainLyrics?: string | null;
          lines?: Array<{ time: number; text: string; section?: string }>;
          providerLabel?: string;
        };

        if (!res.ok) {
          setLyricsError(data.error || 'Aucune parole trouvée en ligne.');
          return;
        }

        let lines = data.lines ?? [];
        if (lines.length === 0 && data.syncedLyrics) {
          lines = parseLrc(data.syncedLyrics);
        }
        if (lines.length === 0 && data.plainLyrics) {
          lines = normalizePlainLyrics(data.plainLyrics, currentTrack.duration);
        }

        if (lines.length === 0) {
          setLyricsError('Les paroles reçues sont vides.');
          return;
        }

        setLyricsCache((prev) => ({
          ...prev,
          [currentTrack.id]: {
            trackId: currentTrack.id,
            source: 'online',
            synced: Boolean(data.syncedLyrics || data.lines?.length),
            lines,
            updatedAt: Date.now(),
            providerLabel: data.providerLabel || 'En ligne',
          },
        }));
        showToast('Paroles synchronisées enregistrées en cache');
      } catch {
        setLyricsError(
          'Recherche en ligne inaccessible. Utilisez le moteur hors ligne.'
        );
      } finally {
        setLyricsLoading(false);
      }
    },
    [currentTrack, isOnline, showToast]
  );

  const handleImportLrc = useCallback(
    async (file: File) => {
      if (!currentTrack) return;
      try {
        const text = await file.text();
        const parsed = parseLrc(text);
        const lines =
          parsed.length > 0
            ? parsed
            : normalizePlainLyrics(text, currentTrack.duration);
        if (lines.length === 0) {
          setLyricsError('Fichier LRC vide ou illisible.');
          return;
        }
        setLyricsCache((prev) => ({
          ...prev,
          [currentTrack.id]: {
            trackId: currentTrack.id,
            source: 'imported',
            synced: parsed.length > 0,
            lines,
            updatedAt: Date.now(),
            providerLabel: `Import local · ${file.name}`,
          },
        }));
        setLyricsError(null);
        showToast('Paroles importées');
      } catch {
        setLyricsError('Impossible de lire ce fichier.');
      }
    },
    [currentTrack, showToast]
  );

  const handleImportAudioFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const files = Array.from(fileList);
      const imported: Track[] = [];

      for (const file of files) {
        const { title, artist } = extractTrackMetaFromFilename(file.name);
        const audioUrl = URL.createObjectURL(file);
        const analysis = await analyzeImportedAudioFile(file);
        let artworkUrl: string | null = null;

        if (settings.autoArtwork && isOnline) {
          try {
            const artRes = await fetch('/api/artwork/suggest', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ title, artist }),
            });
            if (artRes.ok) {
              const artData = (await artRes.json()) as { artworkUrl?: string | null };
              artworkUrl = artData.artworkUrl ?? null;
            }
          } catch {
            // Leave null for soft fallback cover
          }
        }

        const newTrack: Track = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title,
          artist,
          album: 'Import local',
          year: new Date().getFullYear(),
          genre: 'Local',
          mood: analysis.bpmEstimate >= 94 ? 'lumineux' : 'calme',
          bpm: analysis.bpmEstimate,
          duration: analysis.duration,
          artworkUrl,
          fallbackHue: Math.floor(Math.random() * 360),
          audioUrl,
          isLocalImport: true,
          favorite: false,
          playCount: 0,
          lastPlayedAt: Date.now(),
          addedAt: Date.now(),
          energyEnvelope: analysis.energyEnvelope,
        };
        imported.push(newTrack);
      }

      if (imported.length > 0) {
        setTracks((prev) => [...imported, ...prev]);
        setQueueIds((prev) => [...imported.map((t) => t.id), ...prev]);
        handlePlayTrack(imported[0]);
        showToast(
          imported.length === 1
            ? `${imported[0].title} ajouté à la bibliothèque`
            : `${imported.length} pistes ajoutées`
        );
      }
    },
    [settings.autoArtwork, isOnline, handlePlayTrack, showToast]
  );

  const handleCreatePlaylist = useCallback(
    (payload: Omit<Playlist, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now();
      const created: Playlist = {
        ...payload,
        id: `pl-${now}`,
        createdAt: now,
        updatedAt: now,
      };
      setCustomPlaylists((prev) => [created, ...prev]);
      showToast(`Playlist « ${created.name} » créée`);
    },
    [showToast]
  );

  const handleGenerateSmartPlaylist = useCallback(
    async (prompt: string, useOnline: boolean) => {
      if (useOnline) {
        try {
          const res = await fetch('/api/smart-playlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, tracks }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              name: string;
              description: string;
              trackIds: string[];
            };
            handleCreatePlaylist({
              name: data.name,
              description: data.description,
              trackIds: data.trackIds,
              isSmart: false,
              smartRule: prompt,
            });
            return;
          }
        } catch {
          // Gracefully fall back to embedded offline smart playlist composer
        }
      }

      const offlineResult = generatePromptSmartPlaylist(tracks, prompt);
      handleCreatePlaylist({
        name: offlineResult.name,
        description: offlineResult.description,
        trackIds: offlineResult.trackIds,
        isSmart: false,
        smartRule: prompt,
      });
    },
    [tracks, handleCreatePlaylist]
  );

  const handleAddTrackToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setCustomPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId && !pl.trackIds.includes(trackId)
            ? { ...pl, trackIds: [...pl.trackIds, trackId], updatedAt: Date.now() }
            : pl
        )
      );
      showToast('Piste ajoutée à la playlist');
    },
    [showToast]
  );

  const handleRemoveTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setCustomPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? {
                ...pl,
                trackIds: pl.trackIds.filter((id) => id !== trackId),
                updatedAt: Date.now(),
              }
            : pl
        )
      );
    },
    []
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setCustomPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
      showToast('Playlist supprimée');
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    resetAllLocalData();
    setSettings(DEFAULT_SETTINGS);
    setTracks(loadTracksWithMeta());
    setCustomPlaylists(loadCustomPlaylists());
    setLyricsCache(loadLyricsCache());
    showToast('Paramètres et cache réinitialisés');
  }, [showToast]);

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('Tucana Music installé');
    }
  }, [installPrompt, showToast]);

  const triggerAudioImport = useCallback(() => {
    importInputRef.current?.click();
  }, []);

  const progressRatio =
    currentTrack && currentTrack.duration > 0
      ? currentTime / currentTrack.duration
      : 0;

  return (
    <MotionConfig reducedMotion={settings.fluidTransitions ? 'user' : 'always'}>
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex transition-colors duration-300">
        {/* Hidden device audio file picker */}
        <input
          ref={importInputRef}
          type="file"
          accept="audio/*,.mp3,.flac,.wav,.m4a,.ogg"
          multiple
          className="sr-only"
          onChange={(e) => {
            void handleImportAudioFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Dynamic Island / custom ROM capsule */}
        <DynamicIsland
          track={currentTrack}
          isPlaying={isPlaying}
          metrics={metrics}
          activeLyric={activeLyricText}
          enabled={settings.dynamicIslandEnabled && !islandDismissed && !playerOpen}
          progressRatio={progressRatio}
          onTogglePlay={handleTogglePlay}
          onPrev={handlePrev}
          onNext={handleNext}
          onOpenPlayer={() => setPlayerOpen(true)}
          onDismiss={() => setIslandDismissed(true)}
        />

        {/* Desktop sleek left rail */}
        <aside className="hidden md:flex flex-col w-60 shrink-0 sticky top-0 h-screen px-4 py-7 border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] pb-24">
          <div className="flex items-center gap-2.5 px-3 mb-9">
            <Disc3 className="h-5 w-5 text-[var(--text-primary)] stroke-[1.7]" aria-hidden="true" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.025em] whitespace-nowrap">
              Tucana
            </span>
          </div>

          <nav aria-label="Navigation principale" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'playlists') setSelectedPlaylistId(null);
                  }}
                  className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-active"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[0_2px_10px_rgba(0,0,0,0.03)]"
                    />
                  )}
                  <Icon className="relative z-10 h-4.5 w-4.5 stroke-[1.75]" aria-hidden="true" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto px-1">
            <button
              type="button"
              onClick={triggerAudioImport}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Importer audio
            </button>
          </div>
        </aside>

        {/* Main view area */}
        <main
          className={`flex-1 min-w-0 px-4 sm:px-6 md:px-10 pt-5 pb-36 md:pb-28 ${
            settings.dynamicIslandEnabled && !islandDismissed ? 'md:pt-20' : 'md:pt-10'
          }`}
        >
          <div className="max-w-5xl mx-auto">
            {/* Compact mobile wordmark row */}
            <div className="flex md:hidden items-center justify-between mb-5 px-1">
              <div className="flex items-center gap-2">
                <Disc3 className="h-4.5 w-4.5 text-[var(--text-primary)] stroke-[1.8]" aria-hidden="true" />
                <span className="font-display text-[17px] font-semibold tracking-[-0.025em]">
                  Tucana
                </span>
              </div>
              <button
                type="button"
                onClick={triggerAudioImport}
                aria-label="Importer un fichier audio"
                className="h-10 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Importer
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeTab}-${selectedPlaylistId ?? 'root'}`}
                initial={settings.fluidTransitions ? { opacity: 0, y: 12 } : { opacity: 0 }}
                animate={{ opacity: 1, y: 0 }}
                exit={settings.fluidTransitions ? { opacity: 0, y: -8 } : { opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'home' && (
                  <HomeView
                    tracks={tracks}
                    currentTrack={currentTrack}
                    isPlaying={isPlaying}
                    metrics={metrics}
                    smartPlaylists={smartPlaylists}
                    onPlayTrack={(t) => handlePlayTrack(t, tracks)}
                    onTogglePlay={handleTogglePlay}
                    onToggleFavorite={handleToggleFavorite}
                    onOpenPlaylist={(pl) => {
                      setSelectedPlaylistId(pl.id);
                      setActiveTab('playlists');
                    }}
                    onOpenLibrary={() => setActiveTab('library')}
                    onOpenPlayer={() => setPlayerOpen(true)}
                    onImportAudio={triggerAudioImport}
                  />
                )}

                {activeTab === 'library' && (
                  <LibraryView
                    tracks={tracks}
                    currentTrack={currentTrack}
                    isPlaying={isPlaying}
                    metrics={metrics}
                    customPlaylists={customPlaylists}
                    onPlayTrack={handlePlayTrack}
                    onTogglePlay={handleTogglePlay}
                    onToggleFavorite={handleToggleFavorite}
                    onAddTrackToPlaylist={handleAddTrackToPlaylist}
                    onImportAudio={triggerAudioImport}
                  />
                )}

                {activeTab === 'playlists' && (
                  <PlaylistsView
                    tracks={tracks}
                    smartPlaylists={smartPlaylists}
                    customPlaylists={customPlaylists}
                    selectedPlaylist={selectedPlaylist}
                    onSelectPlaylist={(pl) => setSelectedPlaylistId(pl?.id ?? null)}
                    onPlayTrack={handlePlayTrack}
                    onOpenCreateModal={() => setPlaylistModalOpen(true)}
                    onDeletePlaylist={handleDeletePlaylist}
                    onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
                  />
                )}

                {activeTab === 'settings' && (
                  <SettingsView
                    settings={settings}
                    onUpdate={handleUpdateSettings}
                    onReset={handleReset}
                    canInstallPwa={Boolean(installPrompt)}
                    onInstallPwa={() => void handleInstallPwa()}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Persistent compact MiniPlayer */}
        <MiniPlayer
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          metrics={metrics}
          volume={volume}
          onTogglePlay={handleTogglePlay}
          onNext={handleNext}
          onToggleFavorite={handleToggleFavorite}
          onOpenPlayer={() => setPlayerOpen(true)}
          onVolumeChange={setVolume}
        />

        {/* Mobile bottom navigation bar (56px, paired with 56px MiniPlayer = 13.2% of 844px) */}
        <nav
          aria-label="Navigation mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 grid grid-cols-4 items-center bg-[var(--bg-surface-elevated)] backdrop-blur-xl border-t border-[var(--border-subtle)]"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'playlists') setSelectedPlaylistId(null);
                }}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="h-[19px] w-[19px] stroke-[1.75]" aria-hidden="true" />
                <span className="text-[10px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Expandable Now Playing full-screen sheet */}
        <NowPlayingSheet
          open={playerOpen}
          track={currentTrack}
          queue={queueTracks}
          isPlaying={isPlaying}
          currentTime={currentTime}
          volume={volume}
          shuffle={shuffle}
          repeat={repeat}
          metrics={metrics}
          settings={settings}
          lyrics={currentLyrics}
          lyricsLoading={lyricsLoading}
          lyricsError={lyricsError}
          isOnline={isOnline}
          sleepMinutesLeft={sleepMinutesLeft}
          onClose={() => setPlayerOpen(false)}
          onTogglePlay={handleTogglePlay}
          onPrev={handlePrev}
          onNext={handleNext}
          onSeek={handleSeek}
          onVolumeChange={setVolume}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={() =>
            setRepeat((r) => (r === 'all' ? 'one' : r === 'one' ? 'off' : 'all'))
          }
          onToggleFavorite={handleToggleFavorite}
          onSelectTrack={(t) => handlePlayTrack(t)}
          onSearchLyricsOnline={(allowGen) => void handleSearchLyricsOnline(allowGen)}
          onGenerateLyricsOffline={handleGenerateLyricsOffline}
          onImportLrc={(f) => void handleImportLrc(f)}
          onUpdateSettings={handleUpdateSettings}
          onSetSleepTimer={(min) => {
            setSleepEndAt(min ? Date.now() + min * 60_000 : null);
            showToast(min ? `Minuterie réglée sur ${min} min` : 'Minuterie désactivée');
          }}
          onOpenSettings={() => setActiveTab('settings')}
        />

        {/* Create playlist / smart playlist modal */}
        <PlaylistModal
          open={playlistModalOpen}
          tracks={tracks}
          isOnline={isOnline}
          onClose={() => setPlaylistModalOpen(false)}
          onCreate={handleCreatePlaylist}
          onGenerateSmart={handleGenerateSmartPlaylist}
        />

        {/* Subtle transient toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.18 }}
              className="fixed bottom-32 md:bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-xs font-medium shadow-lg whitespace-nowrap"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
