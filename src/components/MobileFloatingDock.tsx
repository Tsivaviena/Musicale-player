import { memo, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Home, Library, ListMusic, Pause, Play, Settings, SkipForward } from 'lucide-react';
import type { AudioMetrics, NavTab, Track } from '../types/music';
import { audioEngine } from '../utils/audioEngine';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface MobileFloatingDockProps {
  activeTab: NavTab;
  track: Track | null;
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
 * Unified Material 3 Expressive Floating Capsule Dock for mobile & Tucana Android:
 * - Hovers cleanly above the Android system gesture indicator pill.
 * - Fuses the minimized track player seamlessly above the 4 navigation tabs
 *   inside one cohesive frosted capsule surface.
 * - Runs 60fps rAF hairline progress + expressive spring pill morphing.
 */
export const MobileFloatingDock = memo(function MobileFloatingDock({
  activeTab,
  track,
  isPlaying,
  currentTime,
  metrics,
  onSelectTab,
  onTogglePlay,
  onNext,
  onOpenPlayer,
}: MobileFloatingDockProps) {
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const initialProgress =
    track && track.duration > 0 ? Math.min(1, Math.max(0, currentTime / track.duration)) : 0;

  useEffect(() => {
    const el = progressBarRef.current;
    if (!el || !track) return;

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
  }, [isPlaying, track, currentTime]);

  return (
    <div
      className="md:hidden fixed left-3.5 right-3.5 bottom-dock-safe z-40 pointer-events-none flex justify-center"
      data-testid="mobile-floating-dock"
    >
      <div className="pointer-events-auto w-full max-w-[440px] rounded-[30px] overflow-hidden backdrop-blur-2xl m3-dock-surface">
        {/* Fused minimized player strip inside the same floating capsule */}
        <AnimatePresence initial={false}>
          {track && (
            <motion.div
              key="dock-mini-player"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.72 }}
              className="relative"
            >
              <div className="flex items-center gap-2.5 pl-2.5 pr-1.5 pt-2.5 pb-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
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
                    whileTap={{ scale: 0.86 }}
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
                    whileTap={{ scale: 0.86 }}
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

        {/* Material 3 Expressive Navigation row */}
        <nav
          aria-label="Navigation mobile"
          className="grid grid-cols-4 items-center px-1.5 py-1.5"
        >
          {DOCK_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.88 }}
                transition={{ type: 'spring', stiffness: 600, damping: 28 }}
                onClick={() => onSelectTab(item.id, idx)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-[22px] min-h-[52px] cursor-pointer transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="m3-dock-active-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.62 }}
                    className="absolute inset-x-1 inset-y-0.5 rounded-[20px] bg-[var(--bg-surface-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  />
                )}
                <motion.span
                  animate={{
                    scale: active ? 1.12 : 0.96,
                    y: active ? -1 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 540, damping: 24, mass: 0.58 }}
                  className="relative z-10 flex items-center justify-center"
                >
                  <Icon
                    className={`h-[19px] w-[19px] ${active ? 'stroke-[2.2]' : 'stroke-[1.65]'}`}
                    aria-hidden="true"
                  />
                </motion.span>
                <motion.span
                  animate={{
                    opacity: active ? 1 : 0.78,
                    y: active ? -0.5 : 0,
                    scale: active ? 1.02 : 0.98,
                  }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className={`relative z-10 text-[10px] leading-none truncate max-w-full px-1 ${
                    active ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </motion.span>
              </motion.button>
            );
          })}
        </nav>
      </div>
    </div>
  );
});
