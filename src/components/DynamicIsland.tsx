import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { AudioMetrics, Track } from '../types/music';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface DynamicIslandProps {
  track: Track | null;
  isPlaying: boolean;
  metrics: AudioMetrics;
  activeLyric: string | null;
  enabled: boolean;
  progressRatio: number;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onOpenPlayer: () => void;
  onDismiss: () => void;
}

/**
 * Compact morphing Dynamic Island / custom ROM live notification surface.
 * Mirrors how Tucana Music integrates with HyperOS / Evolution X / LineageOS media capsules.
 */
export function DynamicIsland({
  track,
  isPlaying,
  metrics,
  activeLyric,
  enabled,
  progressRatio,
  onTogglePlay,
  onPrev,
  onNext,
  onOpenPlayer,
  onDismiss,
}: DynamicIslandProps) {
  const [expanded, setExpanded] = useState(false);

  if (!enabled || !track) return null;

  return (
    <div
      className="fixed top-3.5 left-1/2 md:left-[calc(50%+120px)] -translate-x-1/2 z-40 pointer-events-none hidden md:flex justify-center"
      aria-live="polite"
    >
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
        className="pointer-events-auto overflow-hidden rounded-[28px] bg-[#161719]/92 dark:bg-[#1e2022]/94 text-[#f3f3ef] backdrop-blur-xl shadow-[0_14px_40px_rgba(0,0,0,0.22)] border border-white/10"
        style={{
          width: expanded ? 372 : 'auto',
          minWidth: expanded ? 372 : 186,
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {!expanded ? (
            <motion.button
              key="compact"
              type="button"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              onClick={() => setExpanded(true)}
              aria-label={`Déplier la notification de lecture : ${track.title}`}
              className="flex items-center gap-3 px-2.5 py-2 w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 rounded-[28px]"
            >
              <ArtworkCover
                src={track.artworkUrl}
                alt={track.title}
                fallbackHue={track.fallbackHue}
                roundedClass="rounded-full"
                className="w-7 h-7"
              />
              <div className="min-w-0 max-w-[160px] pr-1">
                <p className="text-[12px] font-medium leading-tight truncate text-white/95">
                  {track.title}
                </p>
                {activeLyric && isPlaying ? (
                  <p className="text-[10.5px] text-white/60 truncate leading-tight">
                    {activeLyric}
                  </p>
                ) : (
                  <p className="text-[10.5px] text-white/55 truncate leading-tight">
                    {track.artist}
                  </p>
                )}
              </div>
              <WaveformBars
                bars={metrics.bars}
                count={4}
                isPlaying={isPlaying}
                className="h-3.5 gap-[2px] ml-auto pr-1 text-white/85"
              />
            </motion.button>
          ) : (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="p-4"
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    onOpenPlayer();
                  }}
                  aria-label="Ouvrir le lecteur complet"
                  className="shrink-0 rounded-xl overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  <ArtworkCover
                    src={track.artworkUrl}
                    alt={track.title}
                    fallbackHue={track.fallbackHue}
                    roundedClass="rounded-xl"
                    className="w-12 h-12"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold truncate text-white">
                    {track.title}
                  </p>
                  <p className="text-[12px] text-white/65 truncate">{track.artist}</p>
                  {activeLyric && (
                    <p className="text-[11px] text-white/50 truncate mt-0.5 italic">
                      {activeLyric}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    aria-label="Réduire la capsule"
                    className="h-8 w-8 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      onDismiss();
                    }}
                    aria-label="Masquer l’îlot dynamique"
                    className="h-8 w-8 rounded-full flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3.5 h-[2.5px] w-full rounded-full bg-white/14 overflow-hidden">
                <div
                  className="h-full bg-white/85 rounded-full transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressRatio))})` }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between">
                <WaveformBars
                  bars={metrics.bars}
                  count={8}
                  isPlaying={isPlaying}
                  className="h-4 gap-[2.5px] text-white/80"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onPrev}
                    aria-label="Piste précédente"
                    className="h-9 w-9 rounded-full flex items-center justify-center text-white/85 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <SkipBack className="h-4 w-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Lecture'}
                    className="h-9 w-9 rounded-full flex items-center justify-center bg-white text-[#141517] hover:bg-white/90 transition-transform active:scale-95 cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="Piste suivante"
                    className="h-9 w-9 rounded-full flex items-center justify-center text-white/85 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4 fill-current" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
