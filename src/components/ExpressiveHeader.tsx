import { memo, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Disc3 } from 'lucide-react';
import type { AudioMetrics, Track } from '../types/music';
import { WaveformBars } from './WaveformBars';

interface ExpressiveHeaderProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  metrics: AudioMetrics;
  activeTabLabel: string;
  onOpenPlayer: () => void;
  onLogoClick: () => void;
}

/**
 * Scroll-reactive Material 3 Expressive mobile header ("Musical"):
 * - Dedicated top status-bar scrim prevents page text from ever colliding with phone status icons.
 * - Automatically glides out on scroll-down for full-screen immersion, and springs back on scroll-up.
 * - Reveals a compact translucent surface & live playing capsule when scrolled or active.
 */
export const ExpressiveHeader = memo(function ExpressiveHeader({
  currentTrack,
  isPlaying,
  metrics,
  activeTabLabel,
  onOpenPlayer,
  onLogoClick,
}: ExpressiveHeaderProps) {
  const [visible, setVisible] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const lastYRef = useRef(0);
  const tickingRef = useRef(false);

  useEffect(() => {
    const onScroll = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;

      window.requestAnimationFrame(() => {
        const y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
        const delta = y - lastYRef.current;

        setScrolled(y > 14);

        if (y < 28) {
          setVisible(true);
        } else if (delta > 8 && y > 64) {
          setVisible(false);
        } else if (delta < -6) {
          setVisible(true);
        }

        lastYRef.current = y;
        tickingRef.current = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      {/* Fixed subtle safe-area veil strictly protecting Android status bar icons */}
      <div
        aria-hidden="true"
        className="md:hidden fixed top-0 left-0 right-0 z-30 pointer-events-none transition-colors duration-300"
        style={{
          height: 'var(--safe-top)',
          background: scrolled
            ? 'var(--bg-surface-elevated)'
            : 'linear-gradient(to bottom, var(--bg-canvas) 65%, transparent 100%)',
          backdropFilter: scrolled ? 'blur(18px)' : undefined,
          WebkitBackdropFilter: scrolled ? 'blur(18px)' : undefined,
        }}
      />

      {/* Auto-hiding expressive header anchored cleanly below --safe-top */}
      <motion.header
        initial={false}
        animate={{
          y: visible ? 0 : -68,
          opacity: visible ? 1 : 0,
        }}
        transition={{
          type: 'spring',
          stiffness: 460,
          damping: 36,
          mass: 0.68,
        }}
        data-testid="musical-expressive-header"
        data-visible={visible ? 'true' : 'false'}
        className={`md:hidden fixed left-0 right-0 z-30 px-4 py-2.5 flex items-center justify-between transition-colors duration-300 will-change-transform ${
          scrolled
            ? 'bg-[var(--bg-surface-elevated)] backdrop-blur-xl border-b border-[var(--border-subtle)] shadow-[0_8px_28px_-14px_rgba(0,0,0,0.12)]'
            : 'bg-transparent border-b border-transparent'
        }`}
        style={{
          top: 'var(--safe-top)',
        }}
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onLogoClick}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] rounded-full pr-2 py-0.5"
        >
          <motion.span
            animate={isPlaying ? { rotate: 360 } : { rotate: 0 }}
            transition={
              isPlaying
                ? { duration: 9, repeat: Infinity, ease: 'linear' }
                : { duration: 0.45, ease: 'easeOut' }
            }
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] shrink-0 shadow-xs"
          >
            <Disc3 className="h-4 w-4 stroke-[1.9]" aria-hidden="true" />
          </motion.span>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display text-[19px] font-semibold tracking-[-0.03em] text-[var(--text-primary)] leading-none">
              Musical
            </span>
            <AnimatePresence mode="wait">
              {scrolled && (
                <motion.span
                  key={activeTabLabel}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 4 }}
                  transition={{ duration: 0.16 }}
                  className="text-[11.5px] font-medium text-[var(--text-muted)] truncate leading-none"
                >
                  {activeTabLabel}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </motion.button>

        {/* Expressive compact now-playing shortcut pill */}
        <AnimatePresence>
          {currentTrack && isPlaying && (
            <motion.button
              key="header-live-pill"
              type="button"
              initial={{ opacity: 0, scale: 0.85, x: 10 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.85, x: 8 }}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 480, damping: 30 }}
              onClick={onOpenPlayer}
              aria-label={`Ouvrir ${currentTrack.title}`}
              className="inline-flex items-center gap-2 pl-2.5 pr-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xs text-[var(--text-primary)] cursor-pointer shrink-0 max-w-[148px]"
            >
              <WaveformBars
                bars={metrics.bars}
                count={3}
                isPlaying={isPlaying}
                className="h-3 gap-[2px] text-[var(--text-primary)] shrink-0"
              />
              <span className="text-[11px] font-medium truncate">
                {currentTrack.title}
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </motion.header>
    </>
  );
});
