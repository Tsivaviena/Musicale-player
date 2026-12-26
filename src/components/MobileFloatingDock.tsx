import { memo, useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';
import { Home, Library, ListMusic, Pause, Play, Settings, SkipForward } from 'lucide-react';
import type { AudioMetrics, NavTab, Track } from '../types/music';
import { audioEngine } from '../utils/audioEngine';
import { computeDropletKeyframes, MINI_PLAYER_HIDE_DELAY_MS } from '../utils/dockMotion';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface MobileFloatingDockProps {
  activeTab: NavTab;
  track: Track | null;
  showMiniPlayer: boolean;
  pausedAtMs: number | null;
  isPlaying: boolean;
  currentTime: number;
  metrics: AudioMetrics;
  onSelectTab: (tab: NavTab, originIndex: number) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onOpenPlayer: () => void;
}

const DOCK_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'library', label: 'Bibliothèque', icon: Library },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'settings', label: 'Paramètres', icon: Settings },
];

/**
 * Unified Material 3 Expressive Floating Capsule Dock for mobile & Android:
 * - Shows ONLY the floating dock when no music is active or after 10s stopped.
 * - Drops the mini-player fluidly directly above the dock when music starts.
 * - Animates the active tab pill like a liquid water droplet across taps AND swipes.
 */
export const MobileFloatingDock = memo(function MobileFloatingDock({
  activeTab,
  track,
  showMiniPlayer,
  pausedAtMs,
  isPlaying,
  currentTime,
  metrics,
  onSelectTab,
  onTogglePlay,
  onNext,
  onOpenPlayer,
}: MobileFloatingDockProps) {
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const pauseGraceBarRef = useRef<HTMLDivElement | null>(null);
  const activeIdx = Math.max(0, DOCK_ITEMS.findIndex((i) => i.id === activeTab));
  const prevIdxRef = useRef(activeIdx);

  // Liquid droplet motion values operating smoothly inside the 4-column grid
  const dropletX = useMotionValue(`${activeIdx * 100}%`);
  const dropletScaleX = useMotionValue(1);
  const dropletScaleY = useMotionValue(1);
  const [dropletRadius, setDropletRadius] = useState('20px');

  useEffect(() => {
    const prevIdx = prevIdxRef.current;
    if (prevIdx === activeIdx) return;
    prevIdxRef.current = activeIdx;

    const frames = computeDropletKeyframes(prevIdx, activeIdx);
    const moveCtrl = animate(dropletX, `${activeIdx * 100}%`, {
      type: 'spring',
      stiffness: 430,
      damping: 30,
      mass: 0.72,
    });
    const sxCtrl = animate(dropletScaleX, frames.scaleX, {
      duration: frames.durationSec,
      ease: [0.22, 1, 0.36, 1],
    });
    const syCtrl = animate(dropletScaleY, frames.scaleY, {
      duration: frames.durationSec,
      ease: [0.22, 1, 0.36, 1],
    });
    setDropletRadius('999px');
    const t = window.setTimeout(() => setDropletRadius('20px'), Math.round(frames.durationSec * 680));

    return () => {
      moveCtrl.stop();
      sxCtrl.stop();
      syCtrl.stop();
      window.clearTimeout(t);
    };
  }, [activeIdx, dropletX, dropletScaleX, dropletScaleY]);

  const initialProgress =
    track && track.duration > 0 ? Math.min(1, Math.max(0, currentTime / track.duration)) : 0;

  // 60fps track progress hairline
  useEffect(() => {
    const el = progressBarRef.current;
    if (!el || !track || !showMiniPlayer) return;

    const updateOnce = () => {
      const snap = audioEngine.getPlaybackSnapshot();
      const dur = snap.duration > 0 ? snap.duration : track.duration || 1;
      const ratio = Math.min(1, Math.max(0, snap.currentTime / dur));
      el.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };

    if (!isPlaying) {
      const ratio =
        track.duration > 0 ? Math.min(1, Math.max(0, currentTime / track.duration)) : 0;
      el.style.transform = `scaleX(${ratio.toFixed(4)})`;
      return;
    }

    let rafId = 0;
    const loop = () => {
      updateOnce();
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, track, currentTime, showMiniPlayer]);

  // Subtle 10-second pause grace countdown bar
  useEffect(() => {
    const el = pauseGraceBarRef.current;
    if (!el) return;
    if (isPlaying || !showMiniPlayer || pausedAtMs === null) {
      el.style.transform = 'scaleX(0)';
      return;
    }
    let rafId = 0;
    const tick = () => {
      const elapsed = Date.now() - pausedAtMs;
      const remaining = Math.max(0, 1 - elapsed / MINI_PLAYER_HIDE_DELAY_MS);
      el.style.transform = `scaleX(${remaining.toFixed(4)})`;
      if (remaining > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, showMiniPlayer, pausedAtMs]);

  return (
    <div
      className="md:hidden fixed left-3.5 right-3.5 bottom-dock-safe z-40 pointer-events-none flex justify-center"
      data-testid="mobile-floating-dock"
      data-mini-visible={showMiniPlayer ? 'true' : 'false'}
    >
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.72 }}
        className="pointer-events-auto w-full max-w-[440px] rounded-[30px] overflow-hidden backdrop-blur-2xl m3-dock-surface"
      >
        {/* Expressive drop-down mini-player fused right above the floating dock */}
        <AnimatePresence initial={false}>
          {showMiniPlayer && track && (
            <motion.div
              key="dock-mini-player"
              data-testid="dock-mini-player"
              initial={{ opacity: 0, height: 0, y: -36, scale: 0.9 }}
              animate={{ opacity: 1, height: 'auto', y: 0, scale: 1 }}
              exit={{ opacity: 0, height: 0, y: 18, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 400, damping: 29, mass: 0.76 }}
              className="relative overflow-hidden origin-bottom"
            >
              {/* Subtle 10s pause fade hairline right along top edge */}
              <div className="absolute top-0 left-3 right-3 h-[2px] rounded-full overflow-hidden pointer-events-none">
                <div
                  ref={pauseGraceBarRef}
                  className="h-full bg-[var(--text-muted)]/45 origin-left will-change-transform"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>

              <div className="flex items-center gap-2.5 pl-2.5 pr-1.5 pt-2.5 pb-2">
                <motion.button
                  key={track.id}
                  type="button"
                  initial={{ opacity: 0.35, y: -14, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                  onClick={onOpenPlayer}
                  aria-label={`Ouvrir la lecture en cours : ${track.title} par ${track.artist}`}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-2xl pr-1 py-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
                >
                  <ArtworkCover
                    src={track.artworkUrl}
                    alt={track.title}
                    fallbackHue={track.fallbackHue}
                    roundedClass="rounded-[13px]"
                    className="w-10 h-10 shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold leading-tight text-[var(--text-primary)] truncate">
                      {track.title}
                    </p>
                    <p className="text-[11.5px] text-[var(--text-secondary)] truncate leading-tight mt-0.5">
                      {track.artist}
                    </p>
                  </div>
                  <WaveformBars
                    bars={metrics.bars}
                    count={4}
                    isPlaying={isPlaying}
                    className="h-3.5 gap-[2px] text-[var(--text-secondary)] shrink-0 pr-0.5"
                  />
                </motion.button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
                    className="h-10 w-10 rounded-full flex items-center justify-center bg-[var(--ink-control)] text-[var(--ink-control-text)] shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    )}
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    onClick={onNext}
                    aria-label="Piste suivante"
                    className="h-10 w-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4 fill-current" />
                  </motion.button>
                </div>
              </div>

              {/* Integrated 60fps progress hairline dividing player & navigation */}
              <div className="mx-3 h-[2px] rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  ref={progressBarRef}
                  className="h-full bg-[var(--text-primary)]/80 rounded-full origin-left will-change-transform"
                  style={{ transform: `scaleX(${initialProgress.toFixed(4)})` }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Material 3 Expressive Liquid-Droplet Navigation row */}
        <nav
          aria-label="Navigation mobile"
          className="relative px-1.5 py-1.5"
        >
          {/* Single continuous liquid droplet pill that stretches & morphs between tabs */}
          <div className="absolute inset-x-1.5 inset-y-1.5 pointer-events-none" aria-hidden="true">
            <motion.div
              data-testid="dock-liquid-droplet"
              style={{
                width: '25%',
                height: '100%',
                x: dropletX,
                scaleX: dropletScaleX,
                scaleY: dropletScaleY,
                borderRadius: dropletRadius,
                transformOrigin: '50% 50%',
              }}
              className="will-change-transform transition-[border-radius] duration-200 px-0.5 py-0.5"
            >
              <div className="w-full h-full rounded-[inherit] bg-[var(--bg-surface-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_2px_10px_-3px_rgba(0,0,0,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_2px_12px_-3px_rgba(0,0,0,0.4)]" />
            </motion.div>
          </div>

          <div className="relative z-10 grid grid-cols-4 items-center">
            {DOCK_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.87 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 28 }}
                  onClick={() => onSelectTab(item.id, idx)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-[22px] min-h-[52px] cursor-pointer transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                    active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <motion.span
                    animate={{
                      scale: active ? 1.14 : 0.94,
                      y: active ? -1.5 : 0,
                    }}
                    transition={{ type: 'spring', stiffness: 520, damping: 22, mass: 0.56 }}
                    className="flex items-center justify-center"
                  >
                    <Icon
                      className={`h-[19px] w-[19px] ${active ? 'stroke-[2.25]' : 'stroke-[1.65]'}`}
                      aria-hidden="true"
                    />
                  </motion.span>
                  <motion.span
                    animate={{
                      opacity: active ? 1 : 0.76,
                      y: active ? -0.5 : 0,
                      scale: active ? 1.03 : 0.97,
                    }}
                    transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                    className={`text-[10px] leading-none truncate max-w-full px-1 ${
                      active ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </motion.span>
                </motion.button>
              );
            })}
          </div>
        </nav>
      </motion.div>
    </div>
  );
});
