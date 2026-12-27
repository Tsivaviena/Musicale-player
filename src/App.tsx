import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useTransform,
} from 'framer-motion';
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
  detectTrackLanguage,
  findActiveLyricIndex,
  generateOfflineLyrics,
  normalizePlainLyrics,
  parseLrc,
} from './utils/lyricsEngine';
import {
  searchLyricsOnline,
  suggestArtworkOnline,
} from './utils/onlineLyricsClient';
import {
  isDockPlayerActive,
  isFullscreenPlayerActive,
  isHeroPlayerActive,
  MINI_PLAYER_HIDE_DELAY_MS,
  resolvePausedSurface,
  type PlayerSurface,
} from './utils/dockMotion';
import {
  computeExpressivePageMotion,
  shouldShowHeroPopup,
  type CardOriginRect,
} from './utils/cardExpand';
import { M3_SPRING_SPATIAL, M3_SPRING_TAB_JOURNEY } from './utils/m3Motion';
import {
  isNativeAndroidMediaAvailable,
  notifyNativePlaybackState,
  scanDeviceAudioLibrary,
  setNativeStatusBarStyle,
  subscribeNativePlaybackActions,
  type ScanStatus,
} from './utils/localMediaScanner';
import { pickShuffleTrack } from './utils/homeLayout';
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
import { ExpandingCardSheet, type ExpandedHomeCard } from './components/ExpandingCardSheet';
import { ExpressiveHeader } from './components/ExpressiveHeader';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { MiniPlayer } from './components/MiniPlayer';
import { MobileFloatingDock } from './components/MobileFloatingDock';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { PlaylistModal } from './components/PlaylistModal';
import { PlaylistsView } from './components/PlaylistsView';
import { SettingsView } from './components/SettingsView';
import { UnifiedPlayerMorph } from './components/UnifiedPlayerMorph';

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

const NAV_ORDER: Record<NavTab, number> = {
  home: 0,
  library: 1,
  playlists: 2,
  settings: 3,
};

const NAV_TAB_BY_INDEX: NavTab[] = ['home', 'library', 'playlists', 'settings'];

interface TucanaWindow extends Window {
  __tucanaHandleBack?: () => boolean;
}

const VIEW_VARIANTS = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 24, scale: 0.97, y: 10 }),
  center: { opacity: 1, x: 0, scale: 1, y: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -16, scale: 0.98, y: -6 }),
};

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
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [libraryInitialQuery, setLibraryInitialQuery] = useState<string>('');
  const [playerSurface, setPlayerSurface] = useState<PlayerSurface>('none');
  const [playerOrigin, setPlayerOrigin] = useState<'hero' | 'dock'>('dock');
  const [expandedCard, setExpandedCard] = useState<ExpandedHomeCard | null>(null);
  const [headerScrollTop, setHeaderScrollTop] = useState<number>(0);
  const paneScrollTopsRef = useRef<Record<NavTab, number>>({
    home: 0,
    library: 0,
    playlists: 0,
    settings: 0,
  });
  const paneRefs = useRef<Partial<Record<NavTab, HTMLDivElement | null>>>({});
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
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const [pausedAtMs, setPausedAtMs] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.78);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const metrics = EMPTY_METRICS;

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
  const isNativeAndroid = useMemo(() => isNativeAndroidMediaAvailable(), []);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(
    isNativeAndroid ? 'idle' : 'web-mode'
  );

  const importInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const queueIdsRef = useRef<string[]>(queueIds);
  const tracksRef = useRef<Track[]>(tracks);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const isPlayingRef = useRef(isPlaying);
  const playerSurfaceRef = useRef<PlayerSurface>(playerSurface);
  const autoFetchAttemptedRef = useRef<Set<string>>(new Set());
  const navHistoryRef = useRef<NavTab[]>([]);
  const handleBackRef = useRef<() => boolean>(() => false);
  const offlineSeedRef = useRef<Record<string, number>>({});
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : true
  );
  const tabProgress = useMotionValue<number>(0);
  const tabRibbonX = useTransform(tabProgress, (p) => `-${Math.max(-0.22, Math.min(3.22, p)) * 25}%`);
  const pane0Scale = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 0).scale);
  const pane0Opacity = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 0).opacity);
  const pane0Y = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 0).y);
  const pane0Radius = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 0).borderRadius);
  const pane0Rotate = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 0).rotateZ);
  const pane1Scale = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 1).scale);
  const pane1Opacity = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 1).opacity);
  const pane1Y = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 1).y);
  const pane1Radius = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 1).borderRadius);
  const pane1Rotate = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 1).rotateZ);
  const pane2Scale = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 2).scale);
  const pane2Opacity = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 2).opacity);
  const pane2Y = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 2).y);
  const pane2Radius = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 2).borderRadius);
  const pane2Rotate = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 2).rotateZ);
  const pane3Scale = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 3).scale);
  const pane3Opacity = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 3).opacity);
  const pane3Y = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 3).y);
  const pane3Radius = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 3).borderRadius);
  const pane3Rotate = useTransform(tabProgress, (p) => computeExpressivePageMotion(p, 3).rotateZ);
  const isSwipingTabsRef = useRef(false);
  const tabSwipeRef = useRef<{
    active: boolean;
    locked: 'undecided' | 'horizontal' | 'vertical';
    startX: number;
    startY: number;
    startP: number;
    samples: Array<{ p: number; t: number }>;
  } | null>(null);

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
    const effectiveTime = Math.max(0, currentTime + settings.lyricsOffsetSec);
    const idx = findActiveLyricIndex(currentLyrics.lines, effectiveTime);
    return currentLyrics.lines[idx]?.text ?? null;
  }, [settings.lyricsEnabled, settings.lyricsOffsetSec, currentLyrics, currentTime]);

  const playerOpen = isFullscreenPlayerActive(playerSurface);
  const showHeroPlayer = isHeroPlayerActive(playerSurface);
  const heroVisibleOnActiveTab = shouldShowHeroPopup(playerSurface, activeTab);
  const showMiniPlayer = isDockPlayerActive(playerSurface);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
    queueIdsRef.current = queueIds;
    tracksRef.current = tracks;
    shuffleRef.current = shuffle;
    repeatRef.current = repeat;
    isPlayingRef.current = isPlaying;
    playerSurfaceRef.current = playerSurface;
  }, [currentTrack, queueIds, tracks, shuffle, repeat, isPlaying, playerSurface]);

  // Keep mobile/desktop player gating reactive on resize/orientation changes
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Animate continuous tabProgress ribbon + liquid dock droplet whenever activeTab changes programmatically
  useEffect(() => {
    if (isSwipingTabsRef.current) return;
    const targetIdx = NAV_ORDER[activeTab];
    const dist = Math.abs(targetIdx - tabProgress.get());
    const spring = dist >= 1.4 ? M3_SPRING_TAB_JOURNEY : M3_SPRING_SPATIAL;
    const controls = animate(tabProgress, targetIdx, spring);
    return () => controls.stop();
  }, [activeTab, tabProgress]);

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

  // System / Light / Dark theme synchronization + Android system bar theme-color
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark =
        settings.theme === 'dark' || (settings.theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', isDark);
      const color = isDark ? '#0e0f10' : '#f4f4f1';
      let meta = document.querySelector('meta[name="theme-color"]:not([media])');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', color);
      setNativeStatusBarStyle(isDark);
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

  // Sync audio engine EQ, rate, crossfade & volume
  useEffect(() => {
    audioEngine.applyProfile(settings.audioProfile);
  }, [settings.audioProfile]);

  useEffect(() => {
    audioEngine.setPlaybackRate(settings.playbackRate);
  }, [settings.playbackRate]);

  useEffect(() => {
    audioEngine.setCrossfadeEnabled(settings.crossfadeEnabled);
  }, [settings.crossfadeEnabled]);

  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  // 10-second grace timer hiding the dock mini-player back to 'none' after stopping/pausing
  useEffect(() => {
    if (isPlaying) {
      setPausedAtMs(null);
      return;
    }
    if (playerSurface !== 'dock') return;
    const stamped = pausedAtMs ?? Date.now();
    if (pausedAtMs === null) {
      setPausedAtMs(stamped);
    }
    const remaining = Math.max(0, MINI_PLAYER_HIDE_DELAY_MS - (Date.now() - stamped));
    const timer = window.setTimeout(() => {
      setPlayerSurface((current) =>
        resolvePausedSurface(current, isPlayingRef.current, stamped, Date.now())
      );
    }, remaining + 30);
    return () => window.clearTimeout(timer);
  }, [playerSurface, isPlaying, pausedAtMs]);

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
    setHasStartedPlayback(true);
    setPausedAtMs(null);
    setPlayerSurface((cur) => (cur === 'none' ? 'fullscreen' : cur));
    setCurrentTrackId(nextTrack.id);
    setCurrentTime(0);
    setIslandDismissed(false);
    audioEngine.loadTrack(nextTrack, 0);
    void audioEngine.play(nextTrack, true);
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
    setHasStartedPlayback(true);
    setPausedAtMs(null);
    setPlayerSurface((cur) => (cur === 'none' ? 'fullscreen' : cur));
    setCurrentTrackId(prevTrack.id);
    setCurrentTime(0);
    audioEngine.loadTrack(prevTrack, 0);
    void audioEngine.play(prevTrack, true);
    setIsPlaying(true);
  }, []);

  const syncNativeState = useCallback(
    (track: Track | null, playing: boolean, positionSec?: number) => {
      if (!track || !settings.systemNotificationsEnabled) return;
      notifyNativePlaybackState({
        title: track.title,
        artist: track.artist,
        album:
          track.album && !/^music$/i.test(track.album.trim()) ? track.album : 'Musical',
        isPlaying: playing,
        durationSec: track.duration,
        positionSec: Math.max(0, positionSec ?? audioEngine.getCurrentTime()),
        playbackRate: settings.playbackRate,
        artworkDataUrl:
          settings.autoArtwork && track.artworkUrl?.startsWith('data:image/')
            ? track.artworkUrl
            : null,
      });
    },
    [settings.systemNotificationsEnabled, settings.playbackRate, settings.autoArtwork]
  );

  useEffect(() => {
    audioEngine.setOnEnded(handleNext);
    return () => audioEngine.setOnEnded(null);
  }, [handleNext]);

  // Listen for real HTMLAudioElement external pauses (calls, headphones unplugged, audio errors)
  useEffect(() => {
    audioEngine.setOnPlayStateChange((playing) => {
      setIsPlaying(playing);
      if (playing) {
        setPausedAtMs(null);
        setHasStartedPlayback(true);
      } else {
        setPausedAtMs(Date.now());
      }
      syncNativeState(currentTrackRef.current, playing);
    });
    return () => audioEngine.setOnPlayStateChange(null);
  }, [syncNativeState]);

  // Reconcile UI state whenever the app returns from background
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const snap = audioEngine.getPlaybackSnapshot();
      setCurrentTime(snap.currentTime);
      if (snap.isPlaying !== isPlayingRef.current) {
        setIsPlaying(snap.isPlaying);
        if (!snap.isPlaying) setPausedAtMs(Date.now());
        syncNativeState(currentTrackRef.current, snap.isPlaying, snap.currentTime);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [syncNativeState]);

  // Lightweight time ticker — direct 60fps DOM updates handle progress bars & visualizer
  // with zero React churn; state only ticks to keep lyrics/timers accurate.
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = playerOpen ? 240 : 900;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setCurrentTime(audioEngine.getCurrentTime());
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, playerOpen]);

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
        setPausedAtMs(Date.now());
        syncNativeState(currentTrackRef.current, false);
        showToast('Lecture arrêtée par la minuterie');
      } else {
        setSleepMinutesLeft(Math.ceil(remainingMs / 60_000));
      }
    };
    tick();
    const id = window.setInterval(tick, 10_000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, showToast, syncNativeState]);

  const handlePlayTrack = useCallback(
    (track: Track, newQueue?: Track[]) => {
      if (newQueue && newQueue.length > 0) {
        setQueueIds(newQueue.map((t) => t.id));
      }
      setLyricsError(null);
      setHasStartedPlayback(true);
      setPausedAtMs(null);
      setPlayerOrigin('dock');
      setPlayerSurface('fullscreen');
      setIslandDismissed(false);
      setCurrentTrackId(track.id);
      setCurrentTime(0);
      audioEngine.loadTrack(track, 0);
      void audioEngine.play(track, true);
      setIsPlaying(true);
      syncNativeState(track, true, 0);
      setTracks((prev) =>
        prev.map((t) =>
          t.id === track.id
            ? { ...t, playCount: t.playCount + 1, lastPlayedAt: Date.now() }
            : t
        )
      );
    },
    [syncNativeState]
  );

  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (isPlaying) {
      const nowPos = audioEngine.getCurrentTime();
      audioEngine.pause();
      setIsPlaying(false);
      setPausedAtMs(Date.now());
      syncNativeState(currentTrack, false, nowPos);
    } else {
      setHasStartedPlayback(true);
      setPausedAtMs(null);
      if (playerSurfaceRef.current === 'none') {
        setPlayerOrigin('dock');
        setPlayerSurface('fullscreen');
      }
      void audioEngine.play(currentTrack, false);
      setIsPlaying(true);
      setIslandDismissed(false);
      syncNativeState(currentTrack, true, audioEngine.getCurrentTime());
    }
  }, [currentTrack, isPlaying, syncNativeState]);

  const handleSeek = useCallback(
    (seconds: number) => {
      audioEngine.seek(seconds);
      setCurrentTime(seconds);
      syncNativeState(currentTrackRef.current, isPlayingRef.current, seconds);
    },
    [syncNativeState]
  );

  // Web/PWA MediaSession API (skipped on native Android APK so WebView never spawns
  // a second ghost controller fighting TucanaPlaybackService in Quick Settings)
  useEffect(() => {
    if (isNativeAndroid) return;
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
      if (typeof navigator.mediaSession.setPositionState === 'function' && currentTrack.duration > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: currentTrack.duration,
            playbackRate: isPlaying ? settings.playbackRate : 0,
            position: Math.max(0, Math.min(currentTrack.duration, audioEngine.getCurrentTime())),
          });
        } catch {
          // Ignore browsers rejecting transient position state
        }
      }
      navigator.mediaSession.setActionHandler('play', () => {
        setHasStartedPlayback(true);
        setPausedAtMs(null);
        setPlayerSurface((cur) => (cur === 'none' ? 'dock' : cur));
        void audioEngine.play(currentTrack);
        setIsPlaying(true);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioEngine.pause();
        setIsPlaying(false);
        setPausedAtMs(Date.now());
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        audioEngine.pause();
        setIsPlaying(false);
        setPausedAtMs(Date.now());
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
    isNativeAndroid,
    currentTrack,
    isPlaying,
    settings.systemNotificationsEnabled,
    settings.autoArtwork,
    settings.playbackRate,
    handlePrev,
    handleNext,
    handleSeek,
  ]);

  // Native Android ForegroundService + MediaSession sync (Quick Settings media player & lockscreen)
  useEffect(() => {
    if (!currentTrack || !settings.systemNotificationsEnabled || !hasStartedPlayback) return;
    syncNativeState(currentTrack, isPlaying);
  }, [
    currentTrack,
    isPlaying,
    hasStartedPlayback,
    settings.systemNotificationsEnabled,
    syncNativeState,
  ]);

  // Native Android Quick Settings media button & seekbar actions
  useEffect(() => {
    return subscribeNativePlaybackActions((action, positionSec) => {
      const active = currentTrackRef.current;
      if (action === 'next') {
        handleNext();
      } else if (action === 'previous') {
        handlePrev();
      } else if (action === 'pause' || action === 'stop') {
        const nowPos = audioEngine.getCurrentTime();
        audioEngine.pause();
        setIsPlaying(false);
        setPausedAtMs(Date.now());
        syncNativeState(active, false, nowPos);
      } else if (action === 'play') {
        if (active) {
          setHasStartedPlayback(true);
          setPausedAtMs(null);
          setPlayerSurface((cur) => (cur === 'none' ? 'dock' : cur));
          void audioEngine.play(active);
          setIsPlaying(true);
          syncNativeState(active, true, audioEngine.getCurrentTime());
        }
      } else if (action === 'toggle') {
        handleTogglePlay();
      } else if (action === 'seek' && typeof positionSec === 'number') {
        handleSeek(positionSec);
      }
    });
  }, [handleNext, handlePrev, handleTogglePlay, handleSeek, syncNativeState]);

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
    const nextSeed = (offlineSeedRef.current[currentTrack.id] ?? -1) + 1;
    offlineSeedRef.current[currentTrack.id] = nextSeed;
    const lang = detectTrackLanguage(currentTrack).toUpperCase();
    const lines = generateOfflineLyrics(currentTrack, currentTrack.energyEnvelope, nextSeed);
    const nextData: LyricsData = {
      trackId: currentTrack.id,
      source: 'offline-ai',
      synced: true,
      lines,
      updatedAt: Date.now(),
      providerLabel: `Modèle local · ${lang}${nextSeed > 0 ? ` · v${nextSeed + 1}` : ''}`,
    };
    setLyricsCache((prev) => ({ ...prev, [currentTrack.id]: nextData }));
    showToast(
      nextSeed > 0
        ? `Nouvelles paroles composées (${lang})`
        : `Paroles composées hors ligne (${lang})`
    );
  }, [currentTrack, showToast]);

  const handleSearchLyricsOnline = useCallback(
    async (allowGenerate: boolean, customQuery?: string) => {
      if (!currentTrack) return;
      if (!isOnline) {
        setLyricsError('Connexion indisponible. Utilisez la création hors ligne ou un fichier .lrc.');
        return;
      }
      setLyricsLoading(true);
      setLyricsError(null);
      try {
        const result = await searchLyricsOnline({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
          fileName: currentTrack.fileName,
          customQuery,
          genre: currentTrack.genre,
          mood: currentTrack.mood,
          duration: currentTrack.duration,
          bpm: currentTrack.bpm,
          allowServerAiFallback: allowGenerate,
        });

        if (!result || result.lines.length === 0) {
          setLyricsError(
            'Aucune parole trouvée automatiquement. Essayez Genius, Paroles.net, Google ou collez les paroles.'
          );
          return;
        }

        if (result.resolvedArtworkUrl && settings.autoArtwork && !currentTrack.artworkUrl) {
          setTracks((prev) =>
            prev.map((t) =>
              t.id === currentTrack.id && !t.artworkUrl
                ? { ...t, artworkUrl: result.resolvedArtworkUrl ?? null }
                : t
            )
          );
        }

        setLyricsCache((prev) => ({
          ...prev,
          [currentTrack.id]: {
            trackId: currentTrack.id,
            source: 'online',
            synced: result.synced,
            lines: result.lines,
            updatedAt: Date.now(),
            providerLabel: result.providerLabel,
          },
        }));
        showToast(
          result.synced
            ? 'Paroles synchronisées enregistrées en cache'
            : 'Paroles enregistrées en cache'
        );
      } catch {
        setLyricsError(
          'Service de paroles inaccessible pour le moment. Réessayez plus tard.'
        );
      } finally {
        setLyricsLoading(false);
      }
    },
    [currentTrack, isOnline, settings.autoArtwork, showToast]
  );

  // Silent one-shot background lyrics fetch for uncached tracks when online
  useEffect(() => {
    if (!currentTrack || !settings.lyricsEnabled || settings.lyricsMode === 'offline' || !isOnline) {
      return;
    }
    if (lyricsCache[currentTrack.id]) return;
    if (autoFetchAttemptedRef.current.has(currentTrack.id)) return;

    autoFetchAttemptedRef.current.add(currentTrack.id);
    let cancelled = false;

    void searchLyricsOnline({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      fileName: currentTrack.fileName,
      genre: currentTrack.genre,
      mood: currentTrack.mood,
      duration: currentTrack.duration,
      bpm: currentTrack.bpm,
      allowServerAiFallback: false,
    }).then((result) => {
      if (cancelled || !result || result.lines.length === 0) return;
      if (result.resolvedArtworkUrl && settings.autoArtwork && !currentTrack.artworkUrl) {
        setTracks((prev) =>
          prev.map((t) =>
            t.id === currentTrack.id && !t.artworkUrl
              ? { ...t, artworkUrl: result.resolvedArtworkUrl ?? null }
              : t
          )
        );
      }
      setLyricsCache((prev) => {
        if (prev[currentTrack.id]) return prev;
        return {
          ...prev,
          [currentTrack.id]: {
            trackId: currentTrack.id,
            source: 'online',
            synced: result.synced,
            lines: result.lines,
            updatedAt: Date.now(),
            providerLabel: result.providerLabel,
          },
        };
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentTrack, settings.lyricsEnabled, settings.lyricsMode, settings.autoArtwork, isOnline, lyricsCache]);

  const handlePasteLyrics = useCallback(
    (rawText: string) => {
      if (!currentTrack) return;
      const parsed = parseLrc(rawText);
      const lines =
        parsed.length > 0
          ? parsed
          : normalizePlainLyrics(rawText, currentTrack.duration);
      if (lines.length === 0) {
        setLyricsError('Texte vide ou illisible.');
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
          providerLabel: parsed.length > 0 ? 'Paroles collées (LRC)' : 'Paroles collées',
        },
      }));
      setLyricsError(null);
      showToast('Paroles enregistrées hors ligne');
    },
    [currentTrack, showToast]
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
          artworkUrl = await suggestArtworkOnline(title, artist);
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
          fileName: file.name,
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

  const handleRescanDevice = useCallback(
    async (requestPermission: boolean) => {
      if (!isNativeAndroid) return;
      setScanStatus('scanning');
      const res = await scanDeviceAudioLibrary(requestPermission);
      setScanStatus(res.status);
      if (res.status === 'ready' && res.tracks.length > 0) {
        setTracks((prev) => {
          const manualImports = prev.filter(
            (t) => t.isLocalImport && !t.id.startsWith('device-')
          );
          return [...res.tracks, ...manualImports];
        });
        setQueueIds(res.tracks.map((t) => t.id));
        if (!currentTrackRef.current || !currentTrackRef.current.id.startsWith('device-')) {
          setCurrentTrackId(res.tracks[0].id);
          audioEngine.loadTrack(res.tracks[0], 0);
        }
        if (Object.keys(res.embeddedLyricsMap).length > 0) {
          setLyricsCache((prev) => {
            const merged = { ...prev };
            for (const [trackId, data] of Object.entries(res.embeddedLyricsMap)) {
              if (!merged[trackId]) {
                merged[trackId] = data;
              }
            }
            return merged;
          });
        }
        showToast(`${res.tracks.length} pistes détectées automatiquement`);
      }
    },
    [isNativeAndroid, showToast]
  );

  // Automatic local audio detection on native Tucana Android APK launch
  useEffect(() => {
    if (!isNativeAndroid) return;
    void handleRescanDevice(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNativeAndroid]);

  const switchTab = useCallback((nextTab: NavTab, clearPlaylist = true) => {
    setActiveTab((prev) => {
      if (prev === nextTab) return prev;
      setNavDirection(NAV_ORDER[nextTab] >= NAV_ORDER[prev] ? 1 : -1);
      navHistoryRef.current = [...navHistoryRef.current.slice(-11), prev];
      return nextTab;
    });
    if (clearPlaylist && nextTab !== 'playlists') {
      setSelectedPlaylistId(null);
    }
  }, []);

  const handleNavigateBack = useCallback((): boolean => {
    if (playlistModalOpen) {
      setPlaylistModalOpen(false);
      return true;
    }
    if (playerOpen) {
      setPlayerSurface('dock');
      if (!isPlayingRef.current) setPausedAtMs(Date.now());
      return true;
    }
    if (expandedCard) {
      setExpandedCard(null);
      return true;
    }
    if (selectedPlaylistId) {
      setNavDirection(-1);
      setSelectedPlaylistId(null);
      return true;
    }
    if (activeTab !== 'home') {
      const history = navHistoryRef.current;
      const previous = history.pop() ?? 'home';
      navHistoryRef.current = history;
      setNavDirection(NAV_ORDER[previous] >= NAV_ORDER[activeTab] ? 1 : -1);
      setActiveTab(previous);
      return true;
    }
    return false;
  }, [playlistModalOpen, playerOpen, expandedCard, selectedPlaylistId, activeTab]);

  useEffect(() => {
    handleBackRef.current = handleNavigateBack;
  }, [handleNavigateBack]);

  // Register global Android back button interceptor & browser history fallback
  useEffect(() => {
    const win = window as TucanaWindow;
    win.__tucanaHandleBack = () => handleBackRef.current();

    const onPopState = () => {
      const handled = handleBackRef.current();
      if (handled) {
        window.history.pushState({ tucana: true }, '');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      delete win.__tucanaHandleBack;
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  // Push a lightweight history entry when opening deep UI layers on mobile web/Android
  useEffect(() => {
    if (playerOpen || expandedCard || playlistModalOpen || selectedPlaylistId || activeTab !== 'home') {
      if (typeof window !== 'undefined' && window.history.state?.tucana !== true) {
        window.history.pushState({ tucana: true }, '');
      }
    }
  }, [playerOpen, expandedCard, playlistModalOpen, selectedPlaylistId, activeTab]);

  // Sync ExpressiveHeader scrollTop whenever activeTab switches
  useEffect(() => {
    setHeaderScrollTop(paneScrollTopsRef.current[activeTab] ?? 0);
  }, [activeTab]);

  const handleOpenPlayer = useCallback((origin: 'hero' | 'dock' = 'dock') => {
    setPlayerOrigin(origin);
    setPlayerSurface('fullscreen');
  }, []);
  const handleClosePlayer = useCallback(
    (target?: 'dock' | 'hero') => {
      if (target === 'hero') {
        setPlayerSurface('hero');
        // Keep current tab if not Settings; only leave Settings so the popup becomes visible
        if (activeTab === 'settings') {
          switchTab('home');
        }
      } else {
        setPlayerSurface('dock');
        if (!isPlayingRef.current) {
          setPausedAtMs(Date.now());
        }
      }
    },
    [activeTab, switchTab]
  );
  const handleOpenLibrary = useCallback(
    (initialQuery?: string, origin?: CardOriginRect, label?: string) => {
      if (origin) {
        setExpandedCard({
          id: `lib-${label ?? initialQuery ?? 'all'}`,
          kind: 'library',
          title: label ?? (initialQuery ? initialQuery : 'Bibliothèque'),
          subtitle: initialQuery ? `Filtré sur « ${initialQuery} »` : 'Explorer tous les titres',
          query: initialQuery ?? '',
          origin,
        });
        return;
      }
      setLibraryInitialQuery(initialQuery ?? '');
      switchTab('library');
    },
    [switchTab]
  );
  const handleOpenPlaylistsTab = useCallback(
    (origin?: CardOriginRect) => {
      if (origin) {
        setExpandedCard({
          id: 'playlists-overview',
          kind: 'playlists',
          title: 'Playlists',
          subtitle: 'Sélections intelligentes et personnelles',
          origin,
        });
        return;
      }
      switchTab('playlists');
    },
    [switchTab]
  );
  const handleOpenCreateModal = useCallback(() => setPlaylistModalOpen(true), []);
  const handleOpenPlaylist = useCallback(
    (pl: Playlist, origin?: CardOriginRect) => {
      if (origin) {
        setExpandedCard({
          id: `pl-${pl.id}`,
          kind: 'playlist',
          title: pl.name,
          subtitle: `${pl.trackIds.length} titre${pl.trackIds.length > 1 ? 's' : ''}`,
          coverUrl: pl.coverUrl ?? null,
          playlist: pl,
          origin,
        });
        return;
      }
      setSelectedPlaylistId(pl.id);
      switchTab('playlists', false);
    },
    [switchTab]
  );
  const handlePaneScroll = useCallback(
    (tab: NavTab, scrollTop: number) => {
      paneScrollTopsRef.current[tab] = scrollTop;
      if (tab === activeTab) {
        setHeaderScrollTop(scrollTop);
      }
    },
    [activeTab]
  );
  const handleSelectPlaylist = useCallback((pl: Playlist | null) => {
    setNavDirection(pl ? 1 : -1);
    setSelectedPlaylistId(pl?.id ?? null);
  }, []);
  const handleSelectMobileTab = useCallback(
    (tab: NavTab, _idx: number) => {
      switchTab(tab);
    },
    [switchTab]
  );
  const handlePlayFromHome = useCallback(
    (t: Track) => handlePlayTrack(t, tracksRef.current),
    [handlePlayTrack]
  );
  const handleShuffleFromHome = useCallback(() => {
    const picked = pickShuffleTrack(tracksRef.current, currentTrackRef.current?.id);
    if (!picked) return;
    setShuffle(true);
    handlePlayTrack(picked, tracksRef.current);
  }, [handlePlayTrack]);

  const handleSurfaceChange = useCallback(
    (next: Exclude<PlayerSurface, 'none'>) => {
      setPlayerSurface(next);
      if (next === 'hero') {
        // Stay on current tab (visible everywhere except Paramètres!)
        if (activeTab === 'settings') {
          switchTab('home');
        }
      } else if (next === 'dock' && !isPlayingRef.current) {
        setPausedAtMs(Date.now());
      }
    },
    [activeTab, switchTab]
  );

  // Continuous 1:1 horizontal swipe across all 4 mobile panes (syncs dock droplet in real time!)
  const handleMainTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!isMobile || playerOpen || expandedCard || playlistModalOpen || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-no-tab-swipe="true"], input, textarea, select, [role="slider"]')
      ) {
        return;
      }
      const touch = e.touches[0];
      tabProgress.stop();
      const startP = tabProgress.get();
      tabSwipeRef.current = {
        active: true,
        locked: 'undecided',
        startX: touch.clientX,
        startY: touch.clientY,
        startP,
        samples: [{ p: startP, t: performance.now() }],
      };
    },
    [isMobile, playerOpen, expandedCard, playlistModalOpen, tabProgress]
  );

  const handleMainTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const st = tabSwipeRef.current;
      if (!st?.active || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - st.startX;
      const dy = touch.clientY - st.startY;

      if (st.locked === 'undecided') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          st.locked = 'horizontal';
          isSwipingTabsRef.current = true;
        } else {
          st.locked = 'vertical';
          st.active = false;
          return;
        }
      }

      if (st.locked !== 'horizontal') return;
      const width = Math.max(320, window.innerWidth);
      const rawP = st.startP - dx / width;
      let nextP = rawP;
      if (rawP < 0) nextP = rawP * 0.24;
      else if (rawP > 3) nextP = 3 + (rawP - 3) * 0.24;
      tabProgress.set(nextP);

      const now = performance.now();
      st.samples.push({ p: nextP, t: now });
      if (st.samples.length > 8) st.samples.shift();
    },
    [tabProgress]
  );

  const handleMainTouchEnd = useCallback(() => {
    const st = tabSwipeRef.current;
    if (!st?.active) return;
    const wasHorizontal = st.locked === 'horizontal';
    tabSwipeRef.current = null;
    isSwipingTabsRef.current = false;

    if (!wasHorizontal) return;

    const currentP = tabProgress.get();
    let velocity = 0;
    if (st.samples.length >= 2) {
      const last = st.samples[st.samples.length - 1];
      const anchor = st.samples[0];
      const dt = (last.t - anchor.t) / 1000;
      if (dt > 0.008) velocity = (last.p - anchor.p) / dt;
    }

    let targetIdx = Math.round(currentP);
    if (velocity > 0.75) targetIdx = Math.min(3, Math.floor(currentP) + 1);
    else if (velocity < -0.75) targetIdx = Math.max(0, Math.ceil(currentP) - 1);
    targetIdx = Math.max(0, Math.min(3, targetIdx));

    animate(tabProgress, targetIdx, {
      type: 'spring',
      stiffness: 295,
      damping: 29,
      mass: 0.8,
      velocity,
    });

    const nextTab = NAV_TAB_BY_INDEX[targetIdx];
    if (nextTab && nextTab !== activeTab) {
      switchTab(nextTab);
    }
  }, [activeTab, switchTab, tabProgress]);

  const progressRatio =
    currentTrack && currentTrack.duration > 0
      ? currentTime / currentTrack.duration
      : 0;

  return (
    <MotionConfig reducedMotion={settings.fluidTransitions ? 'user' : 'always'}>
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex overflow-x-clip transition-colors duration-300">
        {/* Hidden device audio file picker (browser fallback) */}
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
          enabled={
            settings.dynamicIslandEnabled &&
            showMiniPlayer &&
            !islandDismissed
          }
          progressRatio={progressRatio}
          onTogglePlay={handleTogglePlay}
          onPrev={handlePrev}
          onNext={handleNext}
          onOpenPlayer={() => handleOpenPlayer('hero')}
          onDismiss={() => setIslandDismissed(true)}
        />

        {/* Desktop sleek left rail */}
        <aside className="hidden md:flex flex-col w-60 shrink-0 sticky top-0 h-screen px-4 py-7 border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] pb-24">
          <div className="flex items-center gap-2.5 px-3 mb-9">
            <Disc3 className="h-5 w-5 text-[var(--text-primary)] stroke-[1.7]" aria-hidden="true" />
            <span className="font-display text-[18px] font-semibold tracking-[-0.03em] whitespace-nowrap">
              Musical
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
                  onClick={() => switchTab(item.id)}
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

        {/* Expressive auto-hiding mobile header ("Musical") strictly below status bar */}
        <ExpressiveHeader
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          metrics={metrics}
          activeTabLabel={NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? ''}
          scrollTop={isMobile ? headerScrollTop : undefined}
          onOpenPlayer={handleOpenPlayer}
          onLogoClick={() => {
            setExpandedCard(null);
            switchTab('home');
            paneRefs.current.home?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {/* Main view area with independent 100dvh scroll panes on mobile (ZERO empty vertical void!) */}
        <main
          onTouchStart={handleMainTouchStart}
          onTouchMove={handleMainTouchMove}
          onTouchEnd={handleMainTouchEnd}
          onTouchCancel={handleMainTouchEnd}
          className={`flex-1 min-w-0 px-0 md:px-10 md:pb-28 ${
            settings.dynamicIslandEnabled && showMiniPlayer && !islandDismissed ? 'md:pt-20' : 'md:pt-10'
          }`}
        >
          {/* Mobile: continuous 4-pane expressive spatial deck locked to exact viewport height */}
          <div className="md:hidden relative h-[100dvh] w-full overflow-hidden">
            <motion.div
              data-testid="mobile-tab-pager"
              style={{ x: tabRibbonX }}
              className="flex w-[400%] h-full will-change-transform"
            >
              <motion.div
                style={{
                  scale: pane0Scale,
                  opacity: pane0Opacity,
                  y: pane0Y,
                  borderRadius: pane0Radius,
                  rotateZ: pane0Rotate,
                }}
                ref={(el) => {
                  paneRefs.current.home = el;
                }}
                onScroll={(e) => handlePaneScroll('home', e.currentTarget.scrollTop)}
                data-testid="mobile-pane-home"
                className={`w-1/4 h-full shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--bg-canvas)] px-4 sm:px-6 pb-[max(6.2rem,calc(var(--safe-bottom)+5.6rem))] origin-center [contain:layout_style] transition-[padding-top] duration-200 ${
                  heroVisibleOnActiveTab
                    ? 'pt-[max(9.9rem,calc(var(--safe-top)+9.3rem))]'
                    : 'pt-[max(4.3rem,calc(var(--safe-top)+3.75rem))]'
                }`}
                aria-hidden={activeTab !== 'home'}
              >
                <HomeView
                  tracks={tracks}
                  currentTrack={currentTrack}
                  heroSpaceReserved={false}
                  playlists={allPlaylists}
                  isPlaying={isPlaying}
                  metrics={metrics}
                  smartPlaylists={smartPlaylists}
                  onPlayTrack={handlePlayFromHome}
                  onShuffleAll={handleShuffleFromHome}
                  onTogglePlay={handleTogglePlay}
                  onToggleFavorite={handleToggleFavorite}
                  onOpenPlaylist={handleOpenPlaylist}
                  onOpenLibrary={handleOpenLibrary}
                  onOpenPlaylistsTab={handleOpenPlaylistsTab}
                />
              </motion.div>

              <motion.div
                style={{
                  scale: pane1Scale,
                  opacity: pane1Opacity,
                  y: pane1Y,
                  borderRadius: pane1Radius,
                  rotateZ: pane1Rotate,
                }}
                ref={(el) => {
                  paneRefs.current.library = el;
                }}
                onScroll={(e) => handlePaneScroll('library', e.currentTarget.scrollTop)}
                data-testid="mobile-pane-library"
                className={`w-1/4 h-full shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--bg-canvas)] px-4 sm:px-6 pb-[max(6.2rem,calc(var(--safe-bottom)+5.6rem))] origin-center [contain:layout_style] transition-[padding-top] duration-200 ${
                  heroVisibleOnActiveTab
                    ? 'pt-[max(9.9rem,calc(var(--safe-top)+9.3rem))]'
                    : 'pt-[max(4.3rem,calc(var(--safe-top)+3.75rem))]'
                }`}
                aria-hidden={activeTab !== 'library'}
              >
                <LibraryView
                  tracks={tracks}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  metrics={metrics}
                  customPlaylists={customPlaylists}
                  scanStatus={scanStatus}
                  isNativeAndroid={isNativeAndroid}
                  initialQuery={libraryInitialQuery}
                  onPlayTrack={handlePlayTrack}
                  onTogglePlay={handleTogglePlay}
                  onToggleFavorite={handleToggleFavorite}
                  onAddTrackToPlaylist={handleAddTrackToPlaylist}
                  onImportAudio={triggerAudioImport}
                  onRescanDevice={(req) => void handleRescanDevice(req)}
                />
              </motion.div>

              <motion.div
                style={{
                  scale: pane2Scale,
                  opacity: pane2Opacity,
                  y: pane2Y,
                  borderRadius: pane2Radius,
                  rotateZ: pane2Rotate,
                }}
                ref={(el) => {
                  paneRefs.current.playlists = el;
                }}
                onScroll={(e) => handlePaneScroll('playlists', e.currentTarget.scrollTop)}
                data-testid="mobile-pane-playlists"
                className={`w-1/4 h-full shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--bg-canvas)] px-4 sm:px-6 pb-[max(6.2rem,calc(var(--safe-bottom)+5.6rem))] origin-center [contain:layout_style] transition-[padding-top] duration-200 ${
                  heroVisibleOnActiveTab
                    ? 'pt-[max(9.9rem,calc(var(--safe-top)+9.3rem))]'
                    : 'pt-[max(4.3rem,calc(var(--safe-top)+3.75rem))]'
                }`}
                aria-hidden={activeTab !== 'playlists'}
              >
                <PlaylistsView
                  tracks={tracks}
                  smartPlaylists={smartPlaylists}
                  customPlaylists={customPlaylists}
                  selectedPlaylist={selectedPlaylist}
                  onSelectPlaylist={handleSelectPlaylist}
                  onPlayTrack={handlePlayTrack}
                  onOpenCreateModal={handleOpenCreateModal}
                  onDeletePlaylist={handleDeletePlaylist}
                  onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
                />
              </motion.div>

              <motion.div
                style={{
                  scale: pane3Scale,
                  opacity: pane3Opacity,
                  y: pane3Y,
                  borderRadius: pane3Radius,
                  rotateZ: pane3Rotate,
                }}
                ref={(el) => {
                  paneRefs.current.settings = el;
                }}
                onScroll={(e) => handlePaneScroll('settings', e.currentTarget.scrollTop)}
                data-testid="mobile-pane-settings"
                className="w-1/4 h-full shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--bg-canvas)] px-4 sm:px-6 pt-[max(4.3rem,calc(var(--safe-top)+3.75rem))] pb-[max(6.2rem,calc(var(--safe-bottom)+5.6rem))] origin-center [contain:layout_style]"
                aria-hidden={activeTab !== 'settings'}
              >
                <SettingsView
                  settings={settings}
                  onUpdate={handleUpdateSettings}
                  onReset={handleReset}
                  canInstallPwa={Boolean(installPrompt)}
                  onInstallPwa={() => void handleInstallPwa()}
                />
              </motion.div>
            </motion.div>
          </div>

          {/* Desktop: spacious single-column container */}
          <div className="hidden md:block max-w-5xl mx-auto">
            <AnimatePresence mode="wait" initial={false} custom={navDirection}>
              <motion.div
                key={`${activeTab}-${selectedPlaylistId ?? 'root'}`}
                custom={navDirection}
                variants={settings.fluidTransitions ? VIEW_VARIANTS : undefined}
                initial={settings.fluidTransitions ? 'enter' : { opacity: 0 }}
                animate={settings.fluidTransitions ? 'center' : { opacity: 1 }}
                exit={settings.fluidTransitions ? 'exit' : { opacity: 0 }}
                transition={{
                  duration: settings.fluidTransitions ? 0.34 : 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="will-change-transform"
              >
                {activeTab === 'home' && (
                  <HomeView
                    tracks={tracks}
                    currentTrack={currentTrack}
                    heroSpaceReserved={false}
                    playlists={allPlaylists}
                    isPlaying={isPlaying}
                    metrics={metrics}
                    smartPlaylists={smartPlaylists}
                    onPlayTrack={handlePlayFromHome}
                    onShuffleAll={handleShuffleFromHome}
                    onTogglePlay={handleTogglePlay}
                    onToggleFavorite={handleToggleFavorite}
                    onOpenPlaylist={handleOpenPlaylist}
                    onOpenLibrary={handleOpenLibrary}
                    onOpenPlaylistsTab={handleOpenPlaylistsTab}
                  />
                )}

                {activeTab === 'library' && (
                  <LibraryView
                    tracks={tracks}
                    currentTrack={currentTrack}
                    isPlaying={isPlaying}
                    metrics={metrics}
                    customPlaylists={customPlaylists}
                    scanStatus={scanStatus}
                    isNativeAndroid={isNativeAndroid}
                    initialQuery={libraryInitialQuery}
                    onPlayTrack={handlePlayTrack}
                    onTogglePlay={handleTogglePlay}
                    onToggleFavorite={handleToggleFavorite}
                    onAddTrackToPlaylist={handleAddTrackToPlaylist}
                    onImportAudio={triggerAudioImport}
                    onRescanDevice={(req) => void handleRescanDevice(req)}
                  />
                )}

                {activeTab === 'playlists' && (
                  <PlaylistsView
                    tracks={tracks}
                    smartPlaylists={smartPlaylists}
                    customPlaylists={customPlaylists}
                    selectedPlaylist={selectedPlaylist}
                    onSelectPlaylist={handleSelectPlaylist}
                    onPlayTrack={handlePlayTrack}
                    onOpenCreateModal={handleOpenCreateModal}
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

        {/* Full-screen Material 3 Container Transform sheet emerging straight out of any tapped Home card */}
        <ExpandingCardSheet
          card={expandedCard}
          tracks={tracks}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          metrics={metrics}
          smartPlaylists={smartPlaylists}
          customPlaylists={customPlaylists}
          scanStatus={scanStatus}
          isNativeAndroid={isNativeAndroid}
          heroSpaceReserved={isMobile && showHeroPlayer && activeTab !== 'settings'}
          onClose={() => setExpandedCard(null)}
          onPlayTrack={handlePlayTrack}
          onTogglePlay={handleTogglePlay}
          onToggleFavorite={handleToggleFavorite}
          onAddTrackToPlaylist={handleAddTrackToPlaylist}
          onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
          onDeletePlaylist={handleDeletePlaylist}
          onOpenCreateModal={handleOpenCreateModal}
          onImportAudio={triggerAudioImport}
          onRescanDevice={(req) => void handleRescanDevice(req)}
        />

        {/* SINGLE CONTINUOUSLY MORPHING PLAYER (Mobile & Android only: dock <-> fullscreen <-> hero) */}
        {isMobile && (
          <UnifiedPlayerMorph
            surface={playerSurface}
            activeTab={activeTab}
            track={currentTrack}
            queue={queueTracks}
            isPlaying={isPlaying}
            currentTime={currentTime}
            pausedAtMs={pausedAtMs}
            volume={volume}
            shuffle={shuffle}
            repeat={repeat}
            settings={settings}
            lyrics={currentLyrics}
            lyricsLoading={lyricsLoading}
            lyricsError={lyricsError}
            isOnline={isOnline}
            sleepMinutesLeft={sleepMinutesLeft}
            onSurfaceChange={handleSurfaceChange}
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
            onSearchLyricsOnline={(allowGen, customQuery) =>
              void handleSearchLyricsOnline(allowGen, customQuery)
            }
            onGenerateLyricsOffline={handleGenerateLyricsOffline}
            onImportLrc={(f) => void handleImportLrc(f)}
            onPasteLyrics={handlePasteLyrics}
            onUpdateSettings={handleUpdateSettings}
            onSetSleepTimer={(min) => {
              setSleepEndAt(min ? Date.now() + min * 60_000 : null);
              showToast(min ? `Minuterie réglée sur ${min} min` : 'Minuterie désactivée');
            }}
            onOpenSettings={() => switchTab('settings')}
          />
        )}

        {/* Material 3 Expressive Floating Navigation Capsule (Mobile & Android) */}
        <MobileFloatingDock
          activeTab={activeTab}
          liveTabProgress={tabProgress}
          onSelectTab={handleSelectMobileTab}
        />

        {/* Desktop-only MiniPlayer & NowPlayingSheet (prevents duplicate player DOM on mobile!) */}
        {!isMobile && showMiniPlayer && (
          <MiniPlayer
            track={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            metrics={metrics}
            volume={volume}
            onTogglePlay={handleTogglePlay}
            onNext={handleNext}
            onToggleFavorite={handleToggleFavorite}
            onOpenPlayer={() => handleOpenPlayer('dock')}
            onVolumeChange={setVolume}
          />
        )}

        {!isMobile && (
          <NowPlayingSheet
            open={playerOpen}
            openOrigin={playerOrigin}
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
            onClose={handleClosePlayer}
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
            onSearchLyricsOnline={(allowGen, customQuery) =>
              void handleSearchLyricsOnline(allowGen, customQuery)
            }
            onGenerateLyricsOffline={handleGenerateLyricsOffline}
            onImportLrc={(f) => void handleImportLrc(f)}
            onPasteLyrics={handlePasteLyrics}
            onUpdateSettings={handleUpdateSettings}
            onSetSleepTimer={(min) => {
              setSleepEndAt(min ? Date.now() + min * 60_000 : null);
              showToast(min ? `Minuterie réglée sur ${min} min` : 'Minuterie désactivée');
            }}
            onOpenSettings={() => switchTab('settings')}
          />
        )}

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
              className="fixed bottom-[172px] md:bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-xs font-medium shadow-lg whitespace-nowrap"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
