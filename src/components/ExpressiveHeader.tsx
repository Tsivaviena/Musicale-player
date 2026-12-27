import { memo, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Disc3 } from 'lucide-react';
import type { AudioMetrics, Track } from '../types/music';

interface ExpressiveHeaderProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  metrics: AudioMetrics;
  activeTabLabel: string;
  scrollTop?: number;
  onOpenPlayer: () => void;
  onLogoClick: () => void;
}

/**
 * Scroll-reactive Material 3 Expressive mobile header ("Musical"):
 * - Solid opaque status-bar veil prevents scrolled cards from ever bleeding behind status icons.
 * - Automatically glides out on scroll-down for full-screen immersion, and springs back on scroll-up.
 */
export const ExpressiveHeader = memo(function ExpressiveHeader({
  activeTabLabel,
  scrollTop,
  onLogoClick,
}: ExpressiveHeaderProps) {
  const [visible, setVisible] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const lastYRef = useRef(0);
  const tickingRef = useRef(false);

  // Reset visibility when switching to a different tab
  useEffect(() => {
    setVisible(true);
    const y = Math.max(0, scrollTop ?? 0);
    setScrolled(y > 10);
    lastYRef.current = y;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTabLabel]);

  // React smoothly when driven by an independent mobile pane scroll container
  useEffect(() => {
    if (typeof scrollTop !== 'number') return;
    const y = Math.max(0, scrollTop);
    const delta = y - lastYRef.current;

    setScrolled(y > 10);
    if (y < 24) {
      setVisible(true);
    } else if (delta > 8 && y > 56) {
      setVisible(false);
    } else if (delta < -6) {
      setVisible(true);
    }
    lastYRef.current = y;
  }, [scrollTop]);

  // Fallback window scroll listener (when no pane scrollTop is supplied)
  useEffect(() => {
    if (typeof scrollTop === 'number') return;
    const onScroll = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;

      window.requestAnimationFrame(() => {
        const y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
        const delta = y - lastYRef.current;

        setScrolled(y > 10);

        if (y < 24) {
          setVisible(true);
        } else if (delta > 8 && y > 56) {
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
  }, [scrollTop]);

  return (
    <>
      {/* Solid safe-area veil strictly protecting Android status bar icons */}
      <div
        aria-hidden="true"
        className="md:hidden fixed top-0 left-0 right-0 z-30 pointer-events-none"
        style={{
          height: 'var(--safe-top)',
          background: 'var(--bg-canvas)',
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
        className={`md:hidden fixed left-0 right-0 z-30 px-4 py-2.5 flex items-center justify-between transition-colors duration-150 will-change-transform bg-[var(--bg-canvas)] ${
          scrolled
            ? 'border-b border-[var(--border-subtle)] shadow-[0_6px_18px_-14px_rgba(0,0,0,0.14)]'
            : 'border-b border-transparent'
        }`}
        style={{
          top: 'var(--safe-top)',
        }}
      >
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer active:scale-95 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] rounded-full pr-2 py-0.5"
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] shrink-0 shadow-xs"
          >
            <Disc3 className="h-4 w-4 stroke-[1.9]" aria-hidden="true" />
          </span>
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
        </button>
      </motion.header>
    </>
  );
});
