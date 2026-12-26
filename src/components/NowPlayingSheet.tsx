import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
} from 'framer-motion';
import {
  ChevronDown,
  FileText,
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  AudioMetrics,
  AudioProfile,
  LyricsData,
  RepeatMode,
  Track,
} from '../types/music';
import {
  computeSheetVisuals,
  computeVelocityY,
  shouldDismissSheetBidirectional,
  shouldStartSheetDrag,
  type PointerSample,
} from '../utils/sheetGesture';
import { audioEngine } from '../utils/audioEngine';
import { formatDuration } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';
import { LyricsView } from './LyricsView';
import { RhythmVisualizer } from './RhythmVisualizer';
import { WaveformBars } from './WaveformBars';

interface NowPlayingSheetProps {
  open: boolean;
  openOrigin?: 'hero' | 'dock';
  track: Track | null;
  queue: Track[];
  isPlaying: boolean;
  currentTime: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  metrics: AudioMetrics;
  settings: AppSettings;
  lyrics: LyricsData | null;
  lyricsLoading: boolean;
  lyricsError: string | null;
  isOnline: boolean;
  sleepMinutesLeft: number | null;
  onClose: (target?: 'dock' | 'hero') => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (id: string) => void;
  onSelectTrack: (track: Track) => void;
  onSearchLyricsOnline: (allowGenerate: boolean, customQuery?: string) => void;
  onGenerateLyricsOffline: () => void;
  onImportLrc: (file: File) => void;
  onPasteLyrics: (rawText: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onOpenSettings: () => void;
}

const EQ_OPTIONS: Array<{ id: AudioProfile; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'warm', label: 'Chaleureux' },
  { id: 'clear', label: 'Clair' },
  { id: 'bass', label: 'Graves' },
  { id: 'night', label: 'Nuit' },
];

export function NowPlayingSheet({
  open,
  openOrigin = 'dock',
  track,
  queue,
  isPlaying,
  currentTime,
  volume,
  shuffle,
  repeat,
  metrics,
  settings,
  lyrics,
  lyricsLoading,
  lyricsError,
  isOnline,
  sleepMinutesLeft,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onSelectTrack,
  onSearchLyricsOnline,
  onGenerateLyricsOffline,
  onImportLrc,
  onPasteLyrics,
  onUpdateSettings,
  onSetSleepTimer,
  onOpenSettings,
}: NowPlayingSheetProps) {
  const [rightTab, setRightTab] = useState<'lyrics' | 'queue'>(
    settings.lyricsEnabled ? 'lyrics' : 'queue'
  );
  const [mobilePane, setMobilePane] = useState<'player' | 'lyrics' | 'queue'>('player');
  const [showAudioMenu, setShowAudioMenu] = useState(false);

  const sheetRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const rangeInputRef = useRef<HTMLInputElement | null>(null);
  const elapsedLabelRef = useRef<HTMLSpanElement | null>(null);
  const dragY = useMotionValue(0);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    locked: 'undecided' | 'drag' | 'cancel';
    startedInScrollable: boolean;
    scrollEl: HTMLElement | null;
    scrollTopAtStart: number;
    samples: PointerSample[];
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    locked: 'undecided',
    startedInScrollable: false,
    scrollEl: null,
    scrollTopAtStart: 0,
    samples: [],
  });
  const dismissedByGestureRef = useRef(false);

  const sheetScale = useTransform(dragY, (y) => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    return computeSheetVisuals(y, vh).scale;
  });
  const sheetRadius = useTransform(dragY, (y) => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    return computeSheetVisuals(y, vh).borderRadius;
  });
  const backdropOpacity = useTransform(dragY, (y) => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    return computeSheetVisuals(y, vh).backdropOpacity;
  });
  const sheetTransformOrigin = useTransform(dragY, (y) => (y < 0 ? '50% 6%' : '50% 94%'));

  // Reset drag offset & transient audio menu cleanly whenever the sheet toggles
  useEffect(() => {
    if (open) {
      dismissedByGestureRef.current = false;
      dragY.set(0);
    } else {
      setShowAudioMenu(false);
    }
  }, [open, dragY]);

  // Prevent background page scrolling while the player sheet covers the screen
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        if (showAudioMenu) {
          setShowAudioMenu(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, showAudioMenu, onClose]);

  const finishDrag = useCallback(() => {
    const st = dragStateRef.current;
    if (!st.active) return;

    const wasDragging = st.locked === 'drag';
    const currentOffset = dragY.get();
    const velocityY = computeVelocityY(st.samples);

    st.active = false;
    st.pointerId = null;
    st.locked = 'undecided';
    st.samples = [];

    if (!wasDragging) return;

    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    const decision = shouldDismissSheetBidirectional(currentOffset, velocityY, vh);

    if (decision.dismiss && decision.target) {
      dismissedByGestureRef.current = true;
      const target = decision.target;
      const isFast = decision.reason === 'velocity';
      const destinationY = target === 'hero' ? -(vh + 24) : vh + 24;
      const exitVelocity =
        target === 'hero'
          ? isFast ? Math.min(velocityY, -1600) : Math.min(velocityY, -450)
          : isFast ? Math.max(velocityY, 1600) : Math.max(velocityY, 450);

      let didClose = false;
      const triggerClose = () => {
        if (didClose) return;
        didClose = true;
        onClose(target);
      };

      const stopHandle: { current: (() => void) | null } = { current: null };
      const controls = animate(dragY, destinationY, {
        type: 'spring',
        stiffness: isFast ? 520 : 390,
        damping: isFast ? 46 : 40,
        mass: 0.65,
        velocity: exitVelocity,
        restDelta: 10,
        restSpeed: 120,
        onUpdate: (latest) => {
          if (target === 'hero' ? latest <= -vh * 0.85 : latest >= vh * 0.85) {
            triggerClose();
            stopHandle.current?.();
          }
        },
        onComplete: triggerClose,
      });
      stopHandle.current = () => controls.stop();
    } else {
      animate(dragY, 0, {
        type: 'spring',
        stiffness: 440,
        damping: 36,
        mass: 0.72,
        velocity: velocityY,
      });
    }
  }, [dragY, onClose]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const target = e.target as HTMLElement | null;
    if (!target) return;
    // Never hijack range sliders, audio menus, or explicit no-drag controls
    if (
      target.closest('input[type="range"], [data-no-sheet-drag="true"]')
    ) {
      return;
    }

    const scrollable = target.closest('[data-sheet-scroll="true"]') as HTMLElement | null;
    dragY.stop();

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      locked: 'undecided',
      startedInScrollable: Boolean(scrollable),
      scrollEl: scrollable,
      scrollTopAtStart: scrollable ? scrollable.scrollTop : 0,
      samples: [{ y: e.clientY, time: performance.now() }],
    };
  }, [dragY]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const st = dragStateRef.current;
      if (!st.active || st.pointerId !== e.pointerId) return;

      const deltaX = e.clientX - st.startX;
      const deltaY = e.clientY - st.startY;
      const now = performance.now();

      if (st.locked === 'undecided') {
        if (st.startedInScrollable) {
          const decision = shouldStartSheetDrag(
            deltaX,
            deltaY,
            true,
            st.scrollTopAtStart
          );
          if (decision === 'cancel') {
            st.active = false;
            st.pointerId = null;
            return;
          }
          if (decision === 'undecided') return;
        } else {
          const absX = Math.abs(deltaX);
          const absY = Math.abs(deltaY);
          if (absX < 6 && absY < 6) return;
          if (absX > absY * 0.9) {
            st.active = false;
            st.pointerId = null;
            return;
          }
        }

        st.locked = 'drag';
        st.startY = e.clientY;
        st.samples = [{ y: e.clientY, time: now }];
        try {
          sheetRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if browser refuses pointer capture
        }
      }

      const rawOffset = e.clientY - st.startY;
      // Track 1:1 both downward (to dock) AND upward (to Hero card) outside scroll panes
      dragY.set(st.startedInScrollable ? Math.max(0, rawOffset) : rawOffset);
      st.samples.push({ y: e.clientY, time: now });
      if (st.samples.length > 10) {
        st.samples.shift();
      }
    },
    [dragY]
  );

  // Also support touchmove prevention only when actively dragging down to avoid scroll fighting
  useEffect(() => {
    const el = sheetRef.current;
    if (!open || !el) return;

    const onTouchMove = (e: TouchEvent) => {
      if (dragStateRef.current.locked === 'drag') {
        e.preventDefault();
      }
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, [open]);

  // Smooth 60fps direct-DOM scrubber & elapsed timer update while player sheet is open
  useEffect(() => {
    if (!open || !track) return;

    const applyTime = (t: number, d: number) => {
      const safeDur = Math.max(1, d);
      const ratio = Math.max(0, Math.min(1, t / safeDur));
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      if (rangeInputRef.current && document.activeElement !== rangeInputRef.current) {
        rangeInputRef.current.value = String(Math.min(safeDur, t));
      }
      if (elapsedLabelRef.current) {
        elapsedLabelRef.current.textContent = formatDuration(t);
      }
    };

    if (!isPlaying) {
      applyTime(currentTime, track.duration);
      return;
    }

    let rafId = 0;
    const loop = () => {
      const snap = audioEngine.getPlaybackSnapshot();
      applyTime(snap.currentTime, snap.duration > 0 ? snap.duration : track.duration);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open, isPlaying, track, currentTime]);

  const progress =
    track && track.duration > 0 ? Math.max(0, Math.min(1, currentTime / track.duration)) : 0;
  const beatScale = isPlaying ? 1 + metrics.beatPulse * 0.024 : 1;

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          key="now-playing-portal"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: { duration: dismissedByGestureRef.current ? 0.05 : 0.2 },
          }}
          className="fixed inset-0 z-50"
          data-testid="now-playing-overlay"
        >
          {/* Dimmed backdrop fades continuously as you pull down to reveal the app underneath */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.22 }}
            style={{ opacity: backdropOpacity }}
            className="absolute inset-0 bg-black/32 dark:bg-black/58 pointer-events-none"
          />

          <motion.div
            initial={
              settings.fluidTransitions
                ? openOrigin === 'hero'
                  ? { opacity: 0, scale: 0.9, y: -90 }
                  : { opacity: 0, scale: 0.9, y: 110 }
                : { opacity: 0 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={
              settings.fluidTransitions
                ? { type: 'spring', stiffness: 540, damping: 36, mass: 0.62 }
                : { duration: 0.12 }
            }
            style={{ transformOrigin: openOrigin === 'hero' ? '50% 10%' : '50% 94%' }}
            className="relative h-full w-full"
          >
            <motion.div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-label={`Lecture en cours : ${track.title}`}
              data-testid="now-playing-sheet"
              style={{
                y: dragY,
                scale: sheetScale,
                borderRadius: sheetRadius,
                transformOrigin: sheetTransformOrigin,
                touchAction: mobilePane === 'player' ? 'pan-x' : 'pan-y',
              }}
              onDragStart={(e) => e.preventDefault()}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              className="relative h-full w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden shadow-[0_-10px_50px_rgba(0,0,0,0.22)] will-change-transform select-none"
            >
              {/* Soft artwork-tinted atmospheric wash */}
              <div className="absolute inset-0 ambient-wash pointer-events-none" />

              {/* Subtle Material 3 drag handle affordance safely below Android status bar */}
              <div
                className="relative z-10 flex justify-center pt-sheet-safe pb-0.5 shrink-0 cursor-grab active:cursor-grabbing"
                aria-hidden="true"
              >
                <span className="h-1 w-10 rounded-full bg-[var(--border-strong)] opacity-75" />
              </div>

              {/* Header bar */}
              <header className="relative z-10 flex items-center justify-between px-4 md:px-10 pt-0.5 pb-2 md:h-14 md:py-0 shrink-0 cursor-grab active:cursor-grabbing">
                <button
                  type="button"
                  data-no-sheet-drag="true"
                  onClick={() => onClose('dock')}
                  aria-label="Réduire le lecteur"
                  className="h-11 w-11 -ml-2 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                >
                  <ChevronDown className="h-5 w-5" />
                </button>

              <div className="text-center min-w-0 px-2">
                <p className="text-[11px] font-medium text-[var(--text-muted)] tracking-wide">
                  En lecture
                </p>
                <p className="text-[13px] font-medium text-[var(--text-primary)] truncate max-w-[200px] md:max-w-[340px]">
                  {track.album && !/^music$/i.test(track.album.trim())
                    ? track.album
                    : 'Bibliothèque locale'}
                </p>
              </div>

              <div className="relative" data-no-sheet-drag="true">
                <button
                  type="button"
                  onClick={() => setShowAudioMenu((s) => !s)}
                  aria-label="Options audio et minuterie"
                  aria-expanded={showAudioMenu}
                  className={`h-11 w-11 -mr-2 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    showAudioMenu
                      ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                  }`}
                >
                  <SlidersHorizontal className="h-4.5 w-4.5" />
                </button>
              </div>
          </header>

          {/* Mobile pane switcher */}
          <div className="relative z-10 flex md:hidden justify-center px-5 pb-2 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface-muted)]">
              {(
                [
                  { id: 'player', label: 'Lecture' },
                  { id: 'lyrics', label: 'Paroles' },
                  { id: 'queue', label: 'File' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMobilePane(tab.id)}
                  className={`relative px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    mobilePane === tab.id
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {mobilePane === tab.id && (
                    <motion.span
                      layoutId="mobile-player-pane"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Main dual-column desktop / single-pane mobile content */}
          <div className="relative z-10 flex-1 min-h-0 max-w-6xl w-full mx-auto px-5 md:px-10 pb-8 pt-2 md:pt-4 grid grid-cols-1 md:grid-cols-[minmax(300px,420px)_1fr] gap-8 lg:gap-14 items-stretch">
            {/* Left column: artwork & controls */}
            <div
              className={`${
                mobilePane === 'player' ? 'flex' : 'hidden md:flex'
              } flex-col justify-center min-h-0`}
            >
              <motion.div
                animate={{ scale: isPlaying ? beatScale : 0.96 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="w-full max-w-[330px] md:max-w-[390px] aspect-square mx-auto rounded-[28px] shadow-[0_26px_60px_rgba(0,0,0,0.16)] overflow-hidden"
              >
                <ArtworkCover
                  src={track.artworkUrl}
                  alt={track.title}
                  fallbackHue={track.fallbackHue}
                  roundedClass="rounded-[28px]"
                  className="w-full h-full"
                  priority
                />
              </motion.div>

              <div className="mt-7 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="font-display text-2xl md:text-[26px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                    {track.title}
                  </h2>
                  <p className="text-[14px] text-[var(--text-secondary)] truncate mt-0.5">
                    {track.artist} · {track.bpm} BPM
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(track.id)}
                  aria-label={track.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer shrink-0"
                >
                  <Heart
                    className={`h-5 w-5 ${
                      track.favorite ? 'fill-current text-[var(--text-primary)]' : ''
                    }`}
                  />
                </button>
              </div>

              {/* Living monochrome rhythm signature */}
              <RhythmVisualizer
                isPlaying={isPlaying}
                trackId={track.id}
                bpm={track.bpm}
                className="mt-4"
              />

              {/* Scrubber with 60fps rAF progress glide */}
              <div className="mt-2.5">
                <div className="relative h-5 flex items-center">
                  <div className="w-full h-[3.5px] rounded-full bg-[var(--border-strong)] overflow-hidden">
                    <div
                      ref={progressBarRef}
                      className="h-full bg-[var(--text-primary)] rounded-full origin-left will-change-transform"
                      style={{ transform: `scaleX(${progress.toFixed(4)})` }}
                    />
                  </div>
                  <input
                    ref={rangeInputRef}
                    type="range"
                    aria-label="Position de lecture"
                    min={0}
                    max={Math.max(1, track.duration)}
                    step={0.1}
                    defaultValue={Math.min(track.duration, currentTime)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      const ratio = Math.max(0, Math.min(1, val / Math.max(1, track.duration)));
                      if (progressBarRef.current) {
                        progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
                      }
                      if (elapsedLabelRef.current) {
                        elapsedLabelRef.current.textContent = formatDuration(val);
                      }
                      onSeek(val);
                    }}
                    className="tucana-range absolute inset-0 w-full"
                  />
                </div>
                <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                  <span ref={elapsedLabelRef}>{formatDuration(currentTime)}</span>
                  <WaveformBars
                    bars={metrics.bars}
                    count={7}
                    isPlaying={isPlaying}
                    className="h-3 gap-[2px] text-[var(--text-muted)]"
                  />
                  <span>{formatDuration(track.duration)}</span>
                </div>
              </div>

              {/* Transport controls */}
              <div className="mt-5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label={shuffle ? 'Désactiver la lecture aléatoire' : 'Activer la lecture aléatoire'}
                  className={`h-11 w-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    shuffle
                      ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Shuffle className="h-4.5 w-4.5" />
                </button>

                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Piste précédente"
                  className="h-12 w-12 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] active:scale-95 transition-all cursor-pointer"
                >
                  <SkipBack className="h-6 w-6 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
                  className="h-16 w-16 rounded-full flex items-center justify-center bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-92 active:scale-95 transition-all shadow-[0_10px_28px_rgba(0,0,0,0.16)] cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="h-6.5 w-6.5 fill-current" />
                  ) : (
                    <Play className="h-6.5 w-6.5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Piste suivante"
                  className="h-12 w-12 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] active:scale-95 transition-all cursor-pointer"
                >
                  <SkipForward className="h-6 w-6 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label={`Répétition : ${repeat}`}
                  className={`h-11 w-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    repeat !== 'off'
                      ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {repeat === 'one' ? (
                    <Repeat1 className="h-4.5 w-4.5" />
                  ) : (
                    <Repeat className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>

              {/* Volume row */}
              <div className="mt-5 flex items-center gap-3 text-[var(--text-muted)]">
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="relative flex-1 h-4 flex items-center">
                  <div className="w-full h-[3px] rounded-full bg-[var(--border-strong)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--text-primary)] rounded-full origin-left"
                      style={{ transform: `scaleX(${volume})` }}
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Volume global"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    className="tucana-range absolute inset-0 w-full"
                  />
                </div>
              </div>
            </div>

            {/* Right column: synchronized lyrics & queue */}
            <div
              className={`${
                mobilePane !== 'player' ? 'flex' : 'hidden md:flex'
              } flex-col min-h-0 overflow-hidden`}
            >
              <div className="hidden md:flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface-muted)] self-start mb-4 shrink-0">
                <button
                  type="button"
                  onClick={() => setRightTab('lyrics')}
                  className={`relative inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    rightTab === 'lyrics'
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {rightTab === 'lyrics' && (
                    <motion.span
                      layoutId="desktop-np-tab"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
                    />
                  )}
                  <FileText className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">Paroles</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('queue')}
                  className={`relative inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    rightTab === 'queue'
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {rightTab === 'queue' && (
                    <motion.span
                      layoutId="desktop-np-tab"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
                    />
                  )}
                  <ListMusic className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">File d’attente</span>
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden">
                <AnimatePresence mode="wait">
                  {mobilePane === 'lyrics' ||
                  (mobilePane === 'player' && rightTab === 'lyrics') ? (
                    <motion.div
                      key="lyrics-panel"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      className="h-full"
                    >
                      <LyricsView
                        track={track}
                        lyrics={lyrics}
                        lyricsEnabled={settings.lyricsEnabled}
                        lyricsMode={settings.lyricsMode}
                        lyricsDisplayStyle={settings.lyricsDisplayStyle}
                        lyricsOffsetSec={settings.lyricsOffsetSec}
                        rhythmIntensity={settings.rhythmIntensity}
                        currentTime={currentTime}
                        isPlaying={isPlaying}
                        metrics={metrics}
                        isLoading={lyricsLoading}
                        errorMessage={lyricsError}
                        isOnline={isOnline}
                        onSeek={onSeek}
                        onSearchOnline={onSearchLyricsOnline}
                        onGenerateOffline={onGenerateLyricsOffline}
                        onImportLrc={onImportLrc}
                        onPasteLyrics={onPasteLyrics}
                        onUpdateLyricsSettings={(patch) => onUpdateSettings(patch)}
                        onOpenSettings={() => {
                          onClose();
                          onOpenSettings();
                        }}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="queue-panel"
                      data-sheet-scroll="true"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      className="h-full overflow-y-auto soft-scroll pr-1"
                    >
                      <div className="flex flex-col divide-y divide-[var(--border-subtle)]">
                        {queue.map((item) => {
                          const isCurrent = item.id === track.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onSelectTrack(item)}
                              className={`flex items-center gap-3.5 py-3 px-2 rounded-xl text-left transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-[var(--bg-surface-muted)]'
                                  : 'hover:bg-[var(--bg-surface-muted)]/60'
                              }`}
                            >
                              <ArtworkCover
                                src={item.artworkUrl}
                                alt={item.title}
                                fallbackHue={item.fallbackHue}
                                roundedClass="rounded-lg"
                                className="w-11 h-11"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                                  {item.title}
                                </p>
                                <p className="text-[12px] text-[var(--text-secondary)] truncate">
                                  {item.artist} ·{' '}
                                  {item.album && !/^music$/i.test(item.album.trim())
                                    ? item.album
                                    : 'Bibliothèque locale'}
                                </p>
                              </div>
                              {isCurrent ? (
                                <WaveformBars
                                  bars={metrics.bars}
                                  count={4}
                                  isPlaying={isPlaying}
                                  className="h-3.5 gap-[2px] text-[var(--text-primary)]"
                                />
                              ) : (
                                <span className="text-[12px] font-mono tabular-nums text-[var(--text-muted)]">
                                  {formatDuration(item.duration)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Top-level audio options overlay so it always floats cleanly above tabs & lyrics */}
          <AnimatePresence>
            {showAudioMenu && (
              <motion.div
                key="audio-menu-overlay"
                data-no-sheet-drag="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-50 flex items-end sm:items-start sm:justify-end sm:pt-[max(4.25rem,var(--safe-top))] sm:pr-6"
                role="dialog"
                aria-modal="true"
                aria-label="Options audio et minuterie"
              >
                <button
                  type="button"
                  aria-label="Fermer les options audio"
                  onClick={() => setShowAudioMenu(false)}
                  className="absolute inset-0 bg-black/35 dark:bg-black/55 cursor-pointer"
                />
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 18, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="relative z-10 w-full sm:w-80 p-5 pb-[max(1.5rem,var(--safe-bottom))] sm:pb-5 rounded-t-[28px] sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[0_20px_56px_rgba(0,0,0,0.22)]"
                >
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                      Audio et minuterie
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAudioMenu(false)}
                      aria-label="Fermer"
                      className="h-8 w-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                    Profil acoustique
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 mb-4">
                    {EQ_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ audioProfile: opt.id })}
                        className={`py-2 px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          settings.audioProfile === opt.id
                            ? 'bg-[var(--ink-control)] text-[var(--ink-control-text)]'
                            : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                    Vitesse de lecture
                  </p>
                  <div className="grid grid-cols-4 gap-1.5 mb-4">
                    {[0.85, 1, 1.15, 1.25].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => onUpdateSettings({ playbackRate: rate })}
                        className={`py-2 rounded-xl text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                          settings.playbackRate === rate
                            ? 'bg-[var(--ink-control)] text-[var(--ink-control-text)]'
                            : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {rate}×
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Timer className="h-3.5 w-3.5" />
                      Minuterie de veille
                    </span>
                    {sleepMinutesLeft !== null && (
                      <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                        {sleepMinutesLeft} min
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[null, 15, 30, 60].map((min) => (
                      <button
                        key={String(min)}
                        type="button"
                        onClick={() => onSetSleepTimer(min)}
                        className={`py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          (min === null && sleepMinutesLeft === null) ||
                          sleepMinutesLeft === min
                            ? 'bg-[var(--ink-control)] text-[var(--ink-control-text)]'
                            : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {min === null ? 'Off' : `${min}m`}
                      </button>
                    ))}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
