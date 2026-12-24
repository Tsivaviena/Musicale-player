import { motion } from 'framer-motion';
import { Heart, Pause, Play, SkipForward } from 'lucide-react';
import type { AudioMetrics, Track } from '../types/music';
import { formatDuration } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface MiniPlayerProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  metrics: AudioMetrics;
  volume: number;
  onTogglePlay: () => void;
  onNext: () => void;
  onToggleFavorite: (id: string) => void;
  onOpenPlayer: () => void;
  onVolumeChange: (val: number) => void;
}

export function MiniPlayer({
  track,
  isPlaying,
  currentTime,
  metrics,
  volume,
  onTogglePlay,
  onNext,
  onToggleFavorite,
  onOpenPlayer,
  onVolumeChange,
}: MiniPlayerProps) {
  if (!track) return null;
  const progress = track.duration > 0 ? Math.min(1, Math.max(0, currentTime / track.duration)) : 0;

  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
      className="fixed left-0 right-0 bottom-14 md:bottom-0 z-30 h-14 md:h-[72px] bg-[var(--bg-surface-elevated)] backdrop-blur-xl border-t border-[var(--border-subtle)]"
    >
      {/* Ultra-fine progress hairline along top edge */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-[var(--border-subtle)] overflow-hidden">
        <div
          className="h-full bg-[var(--text-primary)] origin-left transition-transform duration-150 ease-linear"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>

      <div className="h-full max-w-[1440px] mx-auto px-3 md:px-6 flex items-center justify-between gap-3">
        {/* Track summary trigger */}
        <button
          type="button"
          onClick={onOpenPlayer}
          aria-label={`Ouvrir la lecture en cours : ${track.title} par ${track.artist}`}
          className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-[260px] text-left rounded-xl py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
        >
          <ArtworkCover
            src={track.artworkUrl}
            alt={track.title}
            fallbackHue={track.fallbackHue}
            roundedClass="rounded-lg"
            className="w-10 h-10 md:w-11 md:h-11"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold leading-tight text-[var(--text-primary)] truncate">
              {track.title}
            </p>
            <p className="text-[12px] text-[var(--text-secondary)] truncate leading-tight mt-0.5">
              {track.artist}
            </p>
          </div>
          <WaveformBars
            bars={metrics.bars}
            count={4}
            isPlaying={isPlaying}
            className="hidden sm:flex h-3.5 gap-[2px] text-[var(--text-secondary)] pr-1"
          />
        </button>

        {/* Center desktop playback controls */}
        <div className="hidden md:flex items-center gap-4">
          <span className="text-[11.5px] font-mono tabular-nums text-[var(--text-muted)] w-10 text-right">
            {formatDuration(currentTime)}
          </span>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
            className="h-11 w-11 rounded-full flex items-center justify-center bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
          >
            {isPlaying ? (
              <Pause className="h-4.5 w-4.5 fill-current" />
            ) : (
              <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Piste suivante"
            className="h-10 w-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
          >
            <SkipForward className="h-4.5 w-4.5 fill-current" />
          </button>
          <span className="text-[11.5px] font-mono tabular-nums text-[var(--text-muted)] w-10">
            {formatDuration(track.duration)}
          </span>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-1 md:gap-3 shrink-0 md:w-[240px] justify-end">
          <button
            type="button"
            onClick={() => onToggleFavorite(track.id)}
            aria-label={track.favorite ? `Retirer ${track.title} des favoris` : `Ajouter ${track.title} aux favoris`}
            className="hidden sm:flex h-11 w-11 rounded-full items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
          >
            <Heart
              className={`h-4.5 w-4.5 transition-transform active:scale-90 ${
                track.favorite ? 'fill-current text-[var(--text-primary)]' : ''
              }`}
            />
          </button>

          {/* Compact volume control on desktop */}
          <div className="hidden lg:flex items-center gap-2 w-28">
            <div className="relative flex-1 h-4 flex items-center">
              <div className="w-full h-[3px] rounded-full bg-[var(--border-strong)] overflow-hidden">
                <div
                  className="h-full bg-[var(--text-primary)] rounded-full origin-left"
                  style={{ transform: `scaleX(${volume})` }}
                />
              </div>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="tucana-range absolute inset-0 w-full"
              />
            </div>
          </div>

          {/* Mobile compact controls */}
          <div className="flex md:hidden items-center">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Lecture'}
              className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--text-primary)] active:scale-90 transition-transform cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="h-5 w-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Piste suivante"
              className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition-transform cursor-pointer"
            >
              <SkipForward className="h-4.5 w-4.5 fill-current" />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
