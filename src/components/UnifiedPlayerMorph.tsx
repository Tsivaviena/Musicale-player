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
  Heart,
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
  AudioProfile,
  LyricsData,
  NavTab,
  RepeatMode,
  Track,
} from '../types/music';
import { audioEngine } from '../utils/audioEngine';
import { MINI_PLAYER_HIDE_DELAY_MS, type PlayerSurface } from '../utils/dockMotion';
import { shouldShowHeroPopup } from '../utils/cardExpand';
import {
  computeMorphGeometry,
  resolveMorphTarget,
  surfaceToMorphProgress,
} from '../utils/playerMorph';
import { formatDuration } from '../utils/smartPlaylist';
import {
  computePlayerPaneTransform,
  M3_SPRING_BOUNCY,
  M3_SPRING_PANE_ZOOM,
  M3_SPRING_SPATIAL,
  resolvePlayerPaneTarget,
} from '../utils/m3Motion';
import { ArtworkCover } from './ArtworkCover';
import { LyricsView } from './LyricsView';
import { RhythmVisualizer } from './RhythmVisualizer';
import { WaveformBars } from './WaveformBars';
import { WavySeekbar } from './WavySeekbar';

interface UnifiedPlayerMorphProps {
  surface: PlayerSurface;
  activeTab: NavTab;
  track: Track | null;
  queue: Track[];
  isPlaying: boolean;
  currentTime: number;
  pausedAtMs: number | null;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  settings: AppSettings;
  lyrics: LyricsData | null;
  lyricsLoading: boolean;
  lyricsError: string | null;
  isOnline: boolean;
  sleepMinutesLeft: number | null;
  onSurfaceChange: (next: Exclude<PlayerSurface, 'none'>) => void;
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

interface MorphSample {
  p: number;
  time: number;
}

type PlayerPaneId = 'player' | 'lyrics' | 'queue';
const PANE_ORDER: Record<PlayerPaneId, 0 | 1 | 2> = { player: 0, lyrics: 1, queue: 2 };
const PANE_BY_INDEX: readonly PlayerPaneId[] = ['player', 'lyrics', 'queue'];

function readSafeInsets(): { top: number; bottom: number } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { top: 0, bottom: 0 };
  }
  const style = getComputedStyle(document.documentElement);
  const top = parseFloat(style.getPropertyValue('--android-status-bar')) || 0;
  const bottom = parseFloat(style.getPropertyValue('--android-nav-bar')) || 0;
  return { top, bottom };
}

/**
 * Single persistent DOM player surface that physically morphs across all three positions:
 *   'dock' (-1)  <--->  'fullscreen' (0)  <--->  'hero' (+1)
 * Zero teleporting, zero separate mounting cards, 1:1 finger tracking in both directions.
 */
export function UnifiedPlayerMorph({
  surface,
  activeTab,
  track,
  queue,
  isPlaying,
  currentTime,
  pausedAtMs,
  volume,
  shuffle,
  repeat,
  settings,
  lyrics,
  lyricsLoading,
  lyricsError,
  isOnline,
  sleepMinutesLeft,
  onSurfaceChange,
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
}: UnifiedPlayerMorphProps) {
  const [mobilePane, setMobilePane] = useState<'player' | 'lyrics' | 'queue'>('player');
  const [showAudioMenu, setShowAudioMenu] = useState(false);
  const [vp, setVp] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
    ...readSafeInsets(),
  }));

  useEffect(() => {
    const update = () =>
      setVp({
        w: window.innerWidth,
        h: window.innerHeight,
        ...readSafeInsets(),
      });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const morphProgress = useMotionValue<number>(surfaceToMorphProgress(surface));
  const paneProgress = useMotionValue<number>(0);
  const surfaceRef = useRef<PlayerSurface>(surface);
  const isDraggingRef = useRef(false);
  const isSwipingPaneRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    originSurface: Exclude<PlayerSurface, 'none'>;
    startX: number;
    startY: number;
    startP: number;
    startPaneP: number;
    moved: boolean;
    locked: 'undecided' | 'drag' | 'pane' | 'cancel';
    allowMorph: boolean;
    allowPane: boolean;
    startedInScrollable: boolean;
    scrollEl: HTMLElement | null;
    scrollTopAtStart: number;
    samples: MorphSample[];
  }>({
    active: false,
    pointerId: null,
    originSurface: 'dock',
    startX: 0,
    startY: 0,
    startP: -1,
    startPaneP: 0,
    moved: false,
    locked: 'undecided',
    allowMorph: true,
    allowPane: false,
    startedInScrollable: false,
    scrollEl: null,
    scrollTopAtStart: 0,
    samples: [],
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentAreaRef = useRef<HTMLDivElement | null>(null);
  const dockProgressRef = useRef<HTMLDivElement | null>(null);
  const dockGraceRef = useRef<HTMLDivElement | null>(null);
  const elapsedRef = useRef<HTMLSpanElement | null>(null);
  const isTouchActiveRef = useRef(false);
  const draggedAtRef = useRef(0);

  // Sync paneProgress whenever mobilePane changes via button click
  const selectPane = useCallback(
    (nextPane: PlayerPaneId) => {
      setMobilePane(nextPane);
      const target = PANE_ORDER[nextPane];
      animate(paneProgress, target, M3_SPRING_PANE_ZOOM);
    },
    [paneProgress]
  );

  // Continuous 3-pane ribbon + expressive zoom/dezoom depth transforms
  const paneRibbonX = useTransform(
    paneProgress,
    (p) => `-${Math.max(-0.22, Math.min(2.22, p)) * 33.3333}%`
  );
  const panePillX = useTransform(
    paneProgress,
    (p) => `${Math.max(0, Math.min(2, p)) * 100}%`
  );
  const pane0Scale = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 0).scale);
  const pane0Opacity = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 0).opacity);
  const pane0Y = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 0).y);
  const pane1Scale = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 1).scale);
  const pane1Opacity = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 1).opacity);
  const pane1Y = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 1).y);
  const pane2Scale = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 2).scale);
  const pane2Opacity = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 2).opacity);
  const pane2Y = useTransform(paneProgress, (p) => computePlayerPaneTransform(p, 2).y);

  // Animate morphProgress whenever React surface changes (button clicks, track launch, back key)
  useEffect(() => {
    surfaceRef.current = surface;
    if (surface === 'none') {
      setShowAudioMenu(false);
      return;
    }
    if (surface !== 'fullscreen') {
      setShowAudioMenu(false);
    }
    if (isDraggingRef.current) return;

    const target = surfaceToMorphProgress(surface);
    const controls = animate(morphProgress, target, M3_SPRING_SPATIAL);
    return () => controls.stop();
  }, [surface, morphProgress]);

  // Continuous geometry derived purely on the GPU/transform pipeline from morphProgress
  const top = useTransform(morphProgress, (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).top);
  const left = useTransform(morphProgress, (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).left);
  const width = useTransform(morphProgress, (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).width);
  const height = useTransform(morphProgress, (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).height);
  const borderRadius = useTransform(
    morphProgress,
    (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).borderRadius
  );
  const backdropOpacity = useTransform(
    morphProgress,
    (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).backdropOpacity
  );
  const dockBarOpacity = useTransform(
    morphProgress,
    (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).dockBarOpacity
  );
  const heroBarOpacity = useTransform(
    morphProgress,
    (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).heroBarOpacity
  );
  const fullContentOpacity = useTransform(
    morphProgress,
    (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).fullContentOpacity
  );
  const fullContentScale = useTransform(
    morphProgress,
    (p) => computeMorphGeometry(p, vp.w, vp.h, vp.top, vp.bottom).fullContentScale
  );

  // 60fps direct-DOM dock hairline & elapsed label (zero React re-renders!)
  useEffect(() => {
    if (!track || surface === 'none') return;

    const apply = (t: number, d: number) => {
      const safeDur = Math.max(1, d);
      const ratio = Math.max(0, Math.min(1, t / safeDur));
      if (dockProgressRef.current) {
        dockProgressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      if (elapsedRef.current) elapsedRef.current.textContent = formatDuration(t);
    };

    if (!isPlaying) {
      apply(currentTime, track.duration);
      return;
    }

    let rafId = 0;
    const tick = () => {
      const snap = audioEngine.getPlaybackSnapshot();
      apply(snap.currentTime, snap.duration > 0 ? snap.duration : track.duration);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [track, surface, isPlaying, currentTime]);

  // 10s pause grace countdown bar along the top edge of the dock surface
  useEffect(() => {
    const el = dockGraceRef.current;
    if (!el) return;
    if (isPlaying || surface !== 'dock' || pausedAtMs === null) {
      el.style.transform = 'scaleX(0)';
      return;
    }
    let rafId = 0;
    const tick = () => {
      const remaining = Math.max(0, 1 - (Date.now() - pausedAtMs) / MINI_PLAYER_HIDE_DELAY_MS);
      el.style.transform = `scaleX(${remaining.toFixed(4)})`;
      if (remaining > 0) rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, surface, pausedAtMs]);

  const computeVelocityP = (samples: MorphSample[]): number => {
    if (samples.length < 2) return 0;
    const last = samples[samples.length - 1];
    let anchor = samples[0];
    for (let i = samples.length - 2; i >= 0; i--) {
      anchor = samples[i];
      if (last.time - anchor.time >= 100) break;
    }
    const dt = (last.time - anchor.time) / 1000;
    return dt > 0.004 ? (last.p - anchor.p) / dt : 0;
  };

  const beginDrag = useCallback(
    (clientX: number, clientY: number, target: HTMLElement | null, pointerId: number | null) => {
      const currentSurface = surfaceRef.current;
      if (currentSurface === 'none' || !target) return false;
      if (target.closest('input[type="range"], [role="slider"]')) return false;

      const blockedByButton =
        currentSurface !== 'fullscreen' &&
        Boolean(
          target.closest(
            'button[aria-label*="pause"], button[aria-label*="Lire"], button[aria-label*="suivante"]'
          )
        );
      if (blockedByButton) return false;

      const allowMorph = !target.closest('[data-no-sheet-drag="true"]');
      const allowPane =
        currentSurface === 'fullscreen' &&
        Boolean(contentAreaRef.current?.contains(target)) &&
        !target.closest('[data-no-pane-swipe="true"]');

      if (!allowMorph && !allowPane) return false;

      const scrollable = target.closest('[data-sheet-scroll="true"]') as HTMLElement | null;
      if (allowMorph) morphProgress.stop();
      if (allowPane) paneProgress.stop();

      const startP = morphProgress.get();
      const startPaneP = paneProgress.get();
      dragRef.current = {
        active: true,
        pointerId,
        originSurface: currentSurface,
        startX: clientX,
        startY: clientY,
        startP,
        startPaneP,
        moved: false,
        locked: 'undecided',
        allowMorph,
        allowPane,
        startedInScrollable: Boolean(scrollable),
        scrollEl: scrollable,
        scrollTopAtStart: scrollable ? scrollable.scrollTop : 0,
        samples: [{ p: startP, time: performance.now() }],
      };
      return true;
    },
    [morphProgress, paneProgress]
  );

  const moveDrag = useCallback(
    (clientX: number, clientY: number, pointerId: number | null): boolean => {
      const st = dragRef.current;
      if (!st.active || st.pointerId !== pointerId) return false;

      const dx = clientX - st.startX;
      const dy = clientY - st.startY;
      const now = performance.now();

      if (st.locked === 'undecided') {
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        if (absX < 6 && absY < 6) return false;

        // Clear horizontal gesture inside fullscreen player -> lock to Lecture <-> Paroles <-> File ribbon
        if (st.allowPane && absX > absY * 1.12) {
          st.locked = 'pane';
          st.moved = true;
          isSwipingPaneRef.current = true;
          st.startX = clientX;
          st.startPaneP = paneProgress.get();
          st.samples = [{ p: st.startPaneP, time: now }];
          if (pointerId !== null) {
            try {
              containerRef.current?.setPointerCapture?.(pointerId);
            } catch {
              // Ignore browsers refusing capture
            }
          }
        } else if (absX > absY * 1.1) {
          st.active = false;
          return false;
        } else {
          if (!st.allowMorph) {
            st.active = false;
            return false;
          }
          // In dock mode, only upward drag lifts the player (downward stays ignored)
          if (st.originSurface === 'dock' && dy > 8) {
            st.active = false;
            return false;
          }
          if (st.startedInScrollable && (st.scrollTopAtStart > 2 || dy <= 0)) {
            st.active = false;
            return false;
          }
          st.locked = 'drag';
          st.moved = true;
          isDraggingRef.current = true;
          st.startY = clientY;
          st.startP = morphProgress.get();
          st.samples = [{ p: st.startP, time: now }];
          if (pointerId !== null) {
            try {
              containerRef.current?.setPointerCapture?.(pointerId);
            } catch {
              // Ignore browsers refusing capture
            }
          }
        }
      }

      if (st.locked === 'pane') {
        const paneWidth = Math.max(300, vp.w);
        const rawPaneP = st.startPaneP - (clientX - st.startX) / paneWidth;
        let nextPaneP = rawPaneP;
        if (rawPaneP < 0) nextPaneP = rawPaneP * 0.22;
        else if (rawPaneP > 2) nextPaneP = 2 + (rawPaneP - 2) * 0.22;
        paneProgress.set(nextPaneP);
        st.samples.push({ p: nextPaneP, time: now });
        if (st.samples.length > 10) st.samples.shift();
        return true;
      }

      const dragDeltaY = clientY - st.startY;
      // Shorter responsive travel span so compact dock bar blossoms smoothly upward
      const travelSpan =
        st.originSurface === 'dock'
          ? Math.max(190, vp.h * 0.32)
          : Math.max(220, vp.h * 0.38);
      const rawNextP = st.startP - dragDeltaY / travelSpan;
      const clampedP = Math.max(-1, Math.min(1, rawNextP));
      morphProgress.set(clampedP);

      st.samples.push({ p: clampedP, time: now });
      if (st.samples.length > 10) st.samples.shift();
      return true;
    },
    [morphProgress, paneProgress, vp.h, vp.w]
  );

  const finishDrag = useCallback(() => {
    const st = dragRef.current;
    if (!st.active) return;

    const mode = st.locked;
    const velP = computeVelocityP(st.samples);
    const origin = st.originSurface;

    st.active = false;
    st.pointerId = null;
    st.locked = 'undecided';
    st.samples = [];
    isDraggingRef.current = false;
    isSwipingPaneRef.current = false;

    if (mode === 'pane') {
      draggedAtRef.current = performance.now();
      const targetIdx = resolvePlayerPaneTarget(paneProgress.get(), velP);
      const nextPane = PANE_BY_INDEX[targetIdx];
      setMobilePane(nextPane);
      animate(paneProgress, targetIdx, {
        ...M3_SPRING_PANE_ZOOM,
        velocity: velP,
      });
      return;
    }

    if (mode !== 'drag') return;
    draggedAtRef.current = performance.now();

    const currentP = morphProgress.get();
    const nextSurface = resolveMorphTarget(origin, currentP, velP);
    const targetP = surfaceToMorphProgress(nextSurface);

    animate(morphProgress, targetP, {
      ...M3_SPRING_SPATIAL,
      stiffness: Math.abs(velP) > 1.1 ? 480 : 380,
      damping: Math.abs(velP) > 1.1 ? 30 : 28,
      velocity: velP,
    });

    onSurfaceChange(nextSurface);
  }, [morphProgress, paneProgress, onSurfaceChange]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch' || isTouchActiveRef.current) return;
      if (e.button !== 0) return;
      const started = beginDrag(e.clientX, e.clientY, e.target as HTMLElement | null, e.pointerId);
      if (!started) return;

      const onWinMove = (ev: MouseEvent) => {
        moveDrag(ev.clientX, ev.clientY, e.pointerId);
      };
      const onWinUp = () => {
        window.removeEventListener('mousemove', onWinMove);
        window.removeEventListener('mouseup', onWinUp);
        finishDrag();
      };
      window.addEventListener('mousemove', onWinMove);
      window.addEventListener('mouseup', onWinUp);
    },
    [beginDrag, moveDrag, finishDrag]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch' || isTouchActiveRef.current) return;
      moveDrag(e.clientX, e.clientY, e.pointerId);
    },
    [moveDrag]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch' || isTouchActiveRef.current) return;
      finishDrag();
    },
    [finishDrag]
  );

  // Native non-passive TouchEvent pipeline — 100% bulletproof swipe UP from compact dock on Android WebView!
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onTouchStart = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      isTouchActiveRef.current = true;
      const t = ev.touches[0];
      beginDrag(t.clientX, t.clientY, ev.target as HTMLElement | null, null);
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      const locked = moveDrag(t.clientX, t.clientY, null);
      if (locked || dragRef.current.locked === 'drag' || dragRef.current.locked === 'pane') {
        ev.preventDefault();
      }
    };

    const onTouchEnd = () => {
      finishDrag();
      window.setTimeout(() => {
        isTouchActiveRef.current = false;
      }, 60);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [beginDrag, moveDrag, finishDrag]);

  const handleOpenTap = useCallback(() => {
    if (performance.now() - draggedAtRef.current < 240) return;
    onSurfaceChange('fullscreen');
  }, [onSurfaceChange]);

  if (!track) return null;

  const isVisible = surface !== 'none';
  const hideHeroOnOtherTab = surface === 'hero' && !shouldShowHeroPopup(surface, activeTab);
  const initialProgress =
    track.duration > 0 ? Math.max(0, Math.min(1, currentTime / track.duration)) : 0;

  return (
    <div className="md:hidden" data-no-tab-swipe="true">
      {/* Continuous dimmed backdrop fading directly with morphProgress */}
      <motion.div
        aria-hidden="true"
        style={{ opacity: isVisible && !hideHeroOnOtherTab ? backdropOpacity : 0 }}
        className="fixed inset-0 z-[45] bg-black/38 dark:bg-black/62 pointer-events-none transition-opacity duration-200"
      />

      {/* SINGLE UNIFIED MORPHING PLAYER CONTAINER */}
      <motion.div
        ref={containerRef}
        role={surface === 'fullscreen' ? 'dialog' : 'region'}
        aria-modal={surface === 'fullscreen' ? true : undefined}
        aria-label={`Lecteur : ${track.title} par ${track.artist}`}
        data-testid="unified-player"
        data-surface={surface}
        data-mini-visible={surface === 'dock' ? 'true' : 'false'}
        initial={false}
        animate={{
          opacity: isVisible && !hideHeroOnOtherTab ? 1 : 0,
          y: hideHeroOnOtherTab ? -96 : 0,
        }}
        transition={{
          type: 'spring',
          stiffness: 460,
          damping: 36,
          mass: 0.65,
        }}
        style={{
          position: 'fixed',
          top,
          left,
          width,
          height,
          borderRadius,
          pointerEvents: isVisible && !hideHeroOnOtherTab ? 'auto' : 'none',
          touchAction: surface === 'fullscreen' ? 'pan-y' : 'none',
        }}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`z-[50] overflow-hidden select-none will-change-[top,left,width,height,border-radius,transform] ${
          surface === 'fullscreen'
            ? 'bg-[var(--bg-canvas)] shadow-[0_-10px_50px_rgba(0,0,0,0.22)]'
            : 'touch-drag-surface bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_14px_38px_-14px_rgba(0,0,0,0.24)]'
        }`}
      >
        {/* Subtle ambient artwork glow */}
        <div className="absolute inset-0 ambient-wash pointer-events-none" />

        {/* === LAYER 1: ULTRA-COMPACT DOCK BAR (visible when morphProgress ≈ -1) === */}
        <motion.div
          data-testid="dock-mini-player"
          style={{
            opacity: dockBarOpacity,
            pointerEvents: surface === 'dock' ? 'auto' : 'none',
          }}
          className="absolute inset-0 flex flex-col justify-center touch-drag-surface cursor-grab active:cursor-grabbing"
        >
          {/* Subtle pull-UP affordance bar right at top center of compact dock pill */}
          <div className="absolute top-[4px] left-1/2 -translate-x-1/2 pointer-events-none" aria-hidden="true">
            <span className="block h-[3px] w-7 rounded-full bg-[var(--border-strong)] opacity-80" />
          </div>

          {/* 10s pause countdown hairline */}
          <div className="absolute top-0 left-4 right-4 h-[2px] rounded-full overflow-hidden pointer-events-none">
            <div
              ref={dockGraceRef}
              className="h-full bg-[var(--text-muted)]/50 origin-left will-change-transform"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>

          <div className="flex items-center gap-2.5 pl-2.5 pr-1.5 h-full">
            <button
              type="button"
              onClick={handleOpenTap}
              aria-label={`Ouvrir la lecture en cours : ${track.title} par ${track.artist}`}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-2xl pr-1 py-1 cursor-pointer"
            >
              <motion.div
                animate={{
                  scale: isPlaying ? [1, 1.045, 1] : 0.94,
                  rotate: isPlaying ? [0, 1.2, 0, -1.2, 0] : 0,
                }}
                transition={
                  isPlaying
                    ? { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
                    : M3_SPRING_BOUNCY
                }
                className="shrink-0"
              >
                <ArtworkCover
                  src={track.artworkUrl}
                  alt={track.title}
                  fallbackHue={track.fallbackHue}
                  roundedClass={isPlaying ? 'rounded-[14px]' : 'rounded-full'}
                  className="w-[42px] h-[42px] shadow-xs transition-[border-radius] duration-300"
                  priority
                />
              </motion.div>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold leading-tight text-[var(--text-primary)] truncate">
                  {track.title}
                </p>
                <p className="text-[11.5px] text-[var(--text-secondary)] truncate leading-tight mt-0.5">
                  {track.artist}
                </p>
              </div>
              <WaveformBars
                count={4}
                isPlaying={isPlaying}
                className="h-3.5 gap-[2px] text-[var(--text-secondary)] shrink-0 pr-0.5"
              />
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.82 }}
                animate={{ borderRadius: isPlaying ? 14 : 999 }}
                transition={M3_SPRING_BOUNCY}
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
                className="h-10 w-10 flex items-center justify-center bg-[var(--ink-control)] text-[var(--ink-control-text)] shadow-xs cursor-pointer"
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={isPlaying ? 'pause' : 'play'}
                    initial={{ scale: 0.55, opacity: 0, rotate: -35 }}
                    animate={{ scale: 1, opacity: 1, rotate: 0 }}
                    exit={{ scale: 0.55, opacity: 0, rotate: 35 }}
                    transition={M3_SPRING_BOUNCY}
                    className="flex items-center justify-center"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.82, x: 2 }}
                transition={M3_SPRING_BOUNCY}
                onClick={onNext}
                aria-label="Piste suivante"
                className="h-10 w-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </motion.button>
            </div>
          </div>

          {/* 60fps playback progress hairline */}
          <div className="absolute bottom-0 left-3.5 right-3.5 h-[2px] rounded-full bg-[var(--border-subtle)] overflow-hidden pointer-events-none">
            <div
              ref={dockProgressRef}
              className="h-full bg-[var(--text-primary)]/85 origin-left will-change-transform"
              style={{ transform: `scaleX(${initialProgress.toFixed(4)})` }}
            />
          </div>
        </motion.div>

        {/* === LAYER 2: COMPACT TOP HERO CARD (visible when morphProgress ≈ +1) === */}
        <motion.div
          data-testid="home-hero-card"
          style={{
            opacity: heroBarOpacity,
            pointerEvents: surface === 'hero' ? 'auto' : 'none',
          }}
          className="absolute inset-0 flex flex-col justify-between touch-drag-surface cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-3 px-3 pt-2.5 flex-1 min-h-0">
            <button
              type="button"
              onClick={handleOpenTap}
              aria-label={`Agrandir le lecteur : ${track.title}`}
              className="shrink-0 w-[56px] h-[56px] rounded-[16px] overflow-hidden shadow-xs cursor-pointer"
            >
              <ArtworkCover
                src={track.artworkUrl}
                alt={track.title}
                fallbackHue={track.fallbackHue}
                roundedClass={isPlaying ? 'rounded-[16px]' : 'rounded-full'}
                className="w-full h-full transition-[border-radius] duration-300"
                priority
              />
            </button>

            <div
              onClick={handleOpenTap}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSurfaceChange('fullscreen');
                }
              }}
              aria-label={`Ouvrir ${track.title} par ${track.artist}`}
              className="min-w-0 flex-1 py-0.5 cursor-pointer"
            >
              <p className="font-display text-[17.5px] font-semibold tracking-[-0.02em] leading-tight text-[var(--text-primary)] truncate">
                {track.title}
              </p>
              <p className="text-[13px] text-[var(--text-secondary)] truncate mt-0.5">
                {track.artist}
              </p>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.82 }}
              animate={{ borderRadius: isPlaying ? 14 : 999 }}
              transition={M3_SPRING_BOUNCY}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
              className="h-10 w-10 shrink-0 flex items-center justify-center bg-[var(--ink-control)] text-[var(--ink-control-text)] shadow-xs cursor-pointer"
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={isPlaying ? 'pause' : 'play'}
                  initial={{ scale: 0.55, opacity: 0, rotate: -35 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  exit={{ scale: 0.55, opacity: 0, rotate: 35 }}
                  transition={M3_SPRING_BOUNCY}
                  className="flex items-center justify-center"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current ml-0.5" />
                  )}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </div>

          <div className="flex justify-center pb-1.5 pointer-events-none" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-[var(--border-strong)] opacity-65" />
          </div>
        </motion.div>

        {/* === LAYER 3: FULLSCREEN MATERIAL 3 PLAYER (visible when morphProgress ≈ 0) === */}
        <motion.div
          data-testid="now-playing-sheet"
          style={{
            opacity: fullContentOpacity,
            scale: fullContentScale,
            pointerEvents: surface === 'fullscreen' ? 'auto' : 'none',
          }}
          className="relative h-full w-full flex flex-col text-[var(--text-primary)] origin-center"
        >
          {/* Top grab affordance safely below Android status bar */}
          <div className="flex justify-center pt-sheet-safe pb-0.5 shrink-0" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-[var(--border-strong)] opacity-75" />
          </div>

          {/* Header */}
          <header className="flex items-center justify-between px-4 pt-0.5 pb-2 shrink-0">
            <button
              type="button"
              data-no-sheet-drag="true"
              onClick={() => onSurfaceChange('dock')}
              aria-label="Réduire le lecteur"
              className="h-11 w-11 -ml-2 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronDown className="h-5 w-5" />
            </button>

            <div className="text-center min-w-0 px-2">
              <p className="text-[11px] font-medium text-[var(--text-muted)] tracking-wide">
                En lecture
              </p>
              <p className="text-[13px] font-medium text-[var(--text-primary)] truncate max-w-[200px]">
                {track.album && !/^music$/i.test(track.album.trim())
                  ? track.album
                  : 'Bibliothèque locale'}
              </p>
            </div>

            <button
              type="button"
              data-no-sheet-drag="true"
              onClick={() => setShowAudioMenu((s) => !s)}
              aria-label="Options audio et minuterie"
              className={`h-11 w-11 -mr-2 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                showAudioMenu
                  ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="h-4.5 w-4.5" />
            </button>
          </header>

          {/* Segmented pane switcher with 1:1 continuously gliding pill */}
          <div className="flex justify-center px-5 pb-2 shrink-0">
            <div className="relative grid grid-cols-3 p-1 rounded-full bg-[var(--bg-surface-muted)] w-[258px]">
              <motion.span
                aria-hidden="true"
                style={{ x: panePillX }}
                className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-[var(--bg-surface)] shadow-xs will-change-transform pointer-events-none"
              />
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
                  data-no-sheet-drag="true"
                  data-no-pane-swipe="true"
                  onClick={() => selectPane(tab.id)}
                  className={`relative z-10 py-1.5 rounded-full text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    mobilePane === tab.id
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Continuous 3-pane horizontal ribbon with expressive zoom/dezoom depth */}
          <div
            ref={contentAreaRef}
            className="flex-1 min-h-0 overflow-hidden"
          >
            <motion.div
              data-testid="player-pane-ribbon"
              data-pane={mobilePane}
              style={{ x: paneRibbonX }}
              className="flex w-[300%] h-full will-change-transform"
            >
              {/* Pane 0: Lecture */}
              <motion.div
                style={{ scale: pane0Scale, opacity: pane0Opacity, y: pane0Y }}
                aria-hidden={mobilePane !== 'player'}
                className="w-1/3 h-full px-5 pb-8 pt-2 flex flex-col justify-center min-h-0 origin-center will-change-transform"
              >
                <div className="relative w-full max-w-[320px] aspect-square mx-auto flex items-center justify-center">
                  {/* Dynamic artwork-tinted breathing aura behind cover */}
                  {isPlaying && (
                    <div
                      aria-hidden="true"
                      className="absolute -inset-6 rounded-full m3-cover-aura pointer-events-none"
                    />
                  )}
                  <motion.div
                    animate={{
                      scale: isPlaying ? 1 : 0.91,
                      borderRadius: isPlaying ? 30 : 48,
                    }}
                    transition={M3_SPRING_BOUNCY}
                    className="relative w-full h-full shadow-[0_26px_60px_-14px_rgba(0,0,0,0.28)] overflow-hidden"
                  >
                    <ArtworkCover
                      src={track.artworkUrl}
                      alt={track.title}
                      fallbackHue={track.fallbackHue}
                      roundedClass={isPlaying ? 'rounded-[30px]' : 'rounded-[48px]'}
                      className="w-full h-full transition-[border-radius] duration-300"
                      priority
                    />
                  </motion.div>
                </div>

                <div className="mt-6 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="font-display text-[24px] font-semibold tracking-[-0.025em] text-[var(--text-primary)] truncate">
                      {track.title}
                    </h2>
                    <p className="text-[14px] text-[var(--text-secondary)] truncate mt-0.5">
                      {track.artist} · {track.bpm} BPM
                    </p>
                  </div>
                  <motion.button
                    type="button"
                    data-no-sheet-drag="true"
                    whileTap={{ scale: 0.78 }}
                    transition={M3_SPRING_BOUNCY}
                    onClick={() => onToggleFavorite(track.id)}
                    aria-label={track.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                    className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Heart
                      className={`h-5 w-5 transition-transform ${
                        track.favorite ? 'fill-current text-[var(--text-primary)] scale-110' : ''
                      }`}
                    />
                  </motion.button>
                </div>

                {/* Living 60fps rhythm visualizer */}
                <div className="mt-3">
                  <RhythmVisualizer isPlaying={isPlaying} trackId={track.id} bpm={track.bpm} />
                </div>

                {/* Signature Material 3 Expressive Wavy Seekbar */}
                <div className="mt-2">
                  <WavySeekbar
                    trackId={track.id}
                    duration={track.duration}
                    currentTime={currentTime}
                    isPlaying={isPlaying}
                    onSeek={onSeek}
                  />
                  <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums text-[var(--text-muted)] mt-1">
                    <span ref={elapsedRef}>{formatDuration(currentTime)}</span>
                    <WaveformBars count={5} isPlaying={isPlaying} className="h-3 gap-[2px]" />
                    <span>{formatDuration(track.duration)}</span>
                  </div>
                </div>

                {/* Transport controls with signature M3 Expressive Play/Pause shape morph */}
                <div className="mt-5 flex items-center justify-between px-1">
                  <motion.button
                    type="button"
                    data-no-sheet-drag="true"
                    whileTap={{ scale: 0.82 }}
                    transition={M3_SPRING_BOUNCY}
                    onClick={onToggleShuffle}
                    aria-label="Lecture aléatoire"
                    className={`h-11 w-11 rounded-full flex items-center justify-center cursor-pointer ${
                      shuffle
                        ? 'm3-dynamic-pill text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Shuffle className="h-4.5 w-4.5" />
                  </motion.button>
                  <motion.button
                    type="button"
                    data-no-sheet-drag="true"
                    whileTap={{ scale: 0.82, x: -3 }}
                    transition={M3_SPRING_BOUNCY}
                    onClick={onPrev}
                    aria-label="Piste précédente"
                    className="h-12 w-12 rounded-full flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
                  >
                    <SkipBack className="h-6 w-6 fill-current" />
                  </motion.button>
                  <motion.button
                    type="button"
                    data-no-sheet-drag="true"
                    whileTap={{ scale: 0.88 }}
                    animate={{
                      borderRadius: isPlaying ? 26 : 999,
                      scale: isPlaying ? 1 : 0.96,
                    }}
                    transition={M3_SPRING_BOUNCY}
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
                    className="h-[72px] w-[72px] flex items-center justify-center bg-[var(--ink-control)] text-[var(--ink-control-text)] shadow-xl cursor-pointer"
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={isPlaying ? 'pause' : 'play'}
                        initial={{ scale: 0.5, opacity: 0, rotate: -35 }}
                        animate={{ scale: 1, opacity: 1, rotate: 0 }}
                        exit={{ scale: 0.5, opacity: 0, rotate: 35 }}
                        transition={M3_SPRING_BOUNCY}
                        className="flex items-center justify-center"
                      >
                        {isPlaying ? (
                          <Pause className="h-7 w-7 fill-current" />
                        ) : (
                          <Play className="h-7 w-7 fill-current ml-0.5" />
                        )}
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                  <button
                    type="button"
                    data-no-sheet-drag="true"
                    onClick={onNext}
                    aria-label="Piste suivante"
                    className="h-12 w-12 rounded-full flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
                  >
                    <SkipForward className="h-6 w-6 fill-current" />
                  </button>
                  <button
                    type="button"
                    data-no-sheet-drag="true"
                    onClick={onCycleRepeat}
                    aria-label="Répéter"
                    className={`h-11 w-11 rounded-full flex items-center justify-center cursor-pointer ${
                      repeat !== 'off'
                        ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {repeat === 'one' ? (
                      <Repeat1 className="h-4.5 w-4.5" />
                    ) : (
                      <Repeat className="h-4.5 w-4.5" />
                    )}
                  </button>
                </div>

                {/* Volume */}
                <div className="mt-5 flex items-center gap-3 px-2">
                  <Volume2 className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                  <div className="relative flex-1 h-5 flex items-center">
                    <div className="w-full h-[3px] rounded-full bg-[var(--border-strong)]/60 overflow-hidden">
                      <div
                        className="h-full bg-[var(--text-primary)] origin-left"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, volume)).toFixed(3)})` }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={volume}
                      aria-label="Volume"
                      onChange={(e) => onVolumeChange(Number(e.target.value))}
                      className="tucana-range absolute inset-0 w-full h-full"
                    />
                  </div>
                </div>
              </motion.div>

              {/* Pane 1: Paroles */}
              <motion.div
                style={{ scale: pane1Scale, opacity: pane1Opacity, y: pane1Y }}
                aria-hidden={mobilePane !== 'lyrics'}
                className="w-1/3 h-full px-5 pb-6 pt-1 flex flex-col min-h-0 origin-center will-change-transform"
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
                  metrics={{
                    energy: isPlaying ? 0.45 : 0.04,
                    bass: isPlaying ? 0.4 : 0.04,
                    mid: isPlaying ? 0.35 : 0.04,
                    treble: isPlaying ? 0.3 : 0.04,
                    beatPulse: 0,
                    bars: new Array(16).fill(isPlaying ? 0.4 : 0.08),
                  }}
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
                    onSurfaceChange('dock');
                    onOpenSettings();
                  }}
                />
              </motion.div>

              {/* Pane 2: File */}
              <motion.div
                style={{ scale: pane2Scale, opacity: pane2Opacity, y: pane2Y }}
                aria-hidden={mobilePane !== 'queue'}
                className="w-1/3 h-full px-5 pb-6 pt-1 flex flex-col min-h-0 origin-center will-change-transform"
              >
                <div
                  data-sheet-scroll="true"
                  className="flex-1 min-h-0 overflow-y-auto soft-scroll flex flex-col gap-1.5"
                >
                  {queue.map((item) => {
                    const active = item.id === track.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (performance.now() - draggedAtRef.current < 220) return;
                          onSelectTrack(item);
                        }}
                        className={`flex items-center gap-3 p-2.5 rounded-[18px] text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-[var(--bg-surface)] border border-[var(--border-strong)]'
                            : 'hover:bg-[var(--bg-surface-muted)]/60'
                        }`}
                      >
                        <ArtworkCover
                          src={item.artworkUrl}
                          alt={item.title}
                          fallbackHue={item.fallbackHue}
                          roundedClass="rounded-[12px]"
                          className="w-11 h-11"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-medium truncate text-[var(--text-primary)]">
                            {item.title}
                          </p>
                          <p className="text-[12px] text-[var(--text-secondary)] truncate">
                            {item.artist}
                          </p>
                        </div>
                        <span className="text-[11.5px] font-mono tabular-nums text-[var(--text-muted)]">
                          {formatDuration(item.duration)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            </motion.div>
          </div>

          {/* Audio options drawer */}
          <AnimatePresence>
            {showAudioMenu && (
              <motion.div
                data-no-sheet-drag="true"
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="absolute inset-x-4 top-[calc(var(--safe-top)+4rem)] z-40 rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl p-4 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Audio et minuterie</span>
                  <button
                    type="button"
                    onClick={() => setShowAudioMenu(false)}
                    aria-label="Fermer"
                    className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {EQ_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ audioProfile: opt.id })}
                      className={`py-2 rounded-xl text-xs font-medium cursor-pointer ${
                        settings.audioProfile === opt.id
                          ? 'bg-[var(--ink-control)] text-[var(--ink-control-text)]'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] mb-2">
                    <Timer className="h-3.5 w-3.5" />
                    <span>Minuterie{sleepMinutesLeft ? ` · ${sleepMinutesLeft} min` : ''}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[null, 15, 30, 60].map((min) => (
                      <button
                        key={String(min)}
                        type="button"
                        onClick={() => onSetSleepTimer(min)}
                        className="py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-surface-muted)] hover:bg-[var(--border-strong)]/40 cursor-pointer"
                      >
                        {min === null ? 'Off' : `${min}m`}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </div>
  );
}
