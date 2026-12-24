import { memo, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { FileText, RefreshCw, Upload, Wifi, WifiOff } from 'lucide-react';
import type { AudioMetrics, LyricsData, LyricsMode, RhythmIntensity, Track } from '../types/music';
import {
  computeWordProgress,
  findActiveLyricIndex,
  splitLyricTokens,
} from '../utils/lyricsEngine';

interface LyricsViewProps {
  track: Track;
  lyrics: LyricsData | null;
  lyricsEnabled: boolean;
  lyricsMode: LyricsMode;
  rhythmIntensity: RhythmIntensity;
  currentTime: number;
  isPlaying: boolean;
  metrics: AudioMetrics;
  isLoading: boolean;
  errorMessage: string | null;
  isOnline: boolean;
  onSeek: (time: number) => void;
  onSearchOnline: (allowGenerate: boolean) => void;
  onGenerateOffline: () => void;
  onImportLrc: (file: File) => void;
  onOpenSettings: () => void;
}

const INTENSITY_FACTOR: Record<RhythmIntensity, number> = {
  subtle: 0.45,
  balanced: 1,
  expressive: 1.6,
};

export const LyricsView = memo(function LyricsView({
  track,
  lyrics,
  lyricsEnabled,
  lyricsMode,
  rhythmIntensity,
  currentTime,
  isPlaying,
  metrics,
  isLoading,
  errorMessage,
  isOnline,
  onSeek,
  onSearchOnline,
  onGenerateOffline,
  onImportLrc,
  onOpenSettings,
}: LyricsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const lines = lyrics?.lines ?? [];
  const activeIdx = findActiveLyricIndex(lines, currentTime);
  const intensity = INTENSITY_FACTOR[rhythmIntensity];
  const pulse = isPlaying ? metrics.beatPulse * intensity : 0;

  useEffect(() => {
    if (!lyricsEnabled || activeIdx < 0) return;
    const el = lineRefs.current[activeIdx];
    const container = containerRef.current;
    if (!el || !container) return;

    const targetTop = el.offsetTop - container.clientHeight * 0.36 + el.clientHeight * 0.5;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    });
  }, [activeIdx, lyricsEnabled, track.id]);

  if (!lyricsEnabled) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12">
        <FileText className="h-9 w-9 text-[var(--text-muted)] stroke-[1.4] mb-4" />
        <p className="text-base font-medium text-[var(--text-primary)]">
          Paroles désactivées
        </p>
        <p className="text-sm text-[var(--text-secondary)] mt-1.5 max-w-xs">
          Réactivez l’affichage synchronisé depuis les paramètres du lecteur.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-5 px-4 py-2 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 transition-opacity cursor-pointer"
        >
          Ouvrir les paramètres
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Clean lyrics toolbar — stays readable and crisp on narrow Android viewports */}
      <div className="flex flex-col gap-2 pb-3 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] min-w-0">
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {lyrics?.providerLabel
                ? lyrics.providerLabel
                : lyricsMode === 'offline'
                ? 'Mode hors ligne'
                : 'Aucune parole en mémoire'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Importer un fichier LRC"
            className="inline-flex items-center justify-center h-8 w-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".lrc,.txt"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportLrc(file);
              e.target.value = '';
            }}
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto touch-pan-x">
          {isOnline && lyricsMode !== 'offline' && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onSearchOnline(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Rechercher
            </button>
          )}
          <button
            type="button"
            disabled={isLoading}
            onClick={onGenerateOffline}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Repères hors ligne
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-[var(--bg-surface-muted)] text-xs text-[var(--text-secondary)] shrink-0">
          {errorMessage}
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center flex-1 py-16 gap-3">
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="w-2 h-2 rounded-full bg-[var(--text-primary)]"
                animate={{ opacity: [0.25, 0.9, 0.25], scale: [0.85, 1.15, 0.85] }}
                transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.16 }}
              />
            ))}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Synchronisation des paroles au rythme…
          </p>
        </div>
      ) : lines.length === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 text-center px-4 py-12">
          <FileText className="h-9 w-9 text-[var(--text-muted)] stroke-[1.35] mb-3.5" />
          <p className="text-base font-medium text-[var(--text-primary)]">
            Aucune parole enregistrée
          </p>
          <p className="text-sm text-[var(--text-secondary)] mt-1.5 max-w-sm">
            Générez une version rythmique hors ligne instantanée ou lancez une recherche automatique en ligne.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-6">
            <button
              type="button"
              onClick={onGenerateOffline}
              className="px-4 py-2.5 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              Composer hors ligne
            </button>
            {isOnline && (
              <button
                type="button"
                onClick={() => onSearchOnline(true)}
                className="px-4 py-2.5 rounded-full text-xs font-medium border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
              >
                Rechercher en ligne
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          data-sheet-scroll="true"
          className="relative flex-1 min-h-0 overflow-y-auto soft-scroll py-12 pr-2"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 14%, black 84%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 14%, black 84%, transparent 100%)',
          }}
        >
          <div className="flex flex-col gap-5 pb-20">
            {lines.map((line, index) => {
              const distance = index - activeIdx;
              const isActive = distance === 0;
              const isPast = distance < 0;
              const absDist = Math.abs(distance);

              const { words, activeWordIndex } = isActive
                ? computeWordProgress(line, lines[index + 1], currentTime, track.duration)
                : { words: splitLyricTokens(line.text), activeWordIndex: -1 };
              const hasSpaces = line.text.includes(' ');

              const targetScale = isActive
                ? 1 + pulse * 0.024
                : absDist === 1
                ? 0.96
                : 0.93;
              const targetOpacity = isActive
                ? 1
                : isPast
                ? Math.max(0.28, 0.5 - absDist * 0.08)
                : Math.max(0.32, 0.62 - absDist * 0.1);

              return (
                <div key={`${line.time}-${index}`} className="flex flex-col gap-1">
                  {line.section && (
                    <span className="text-[11px] font-medium text-[var(--text-muted)] tracking-wide pl-1">
                      {line.section}
                    </span>
                  )}
                  <button
                    ref={(node) => {
                      lineRefs.current[index] = node;
                    }}
                    type="button"
                    onClick={() => onSeek(line.time)}
                    className="group text-left w-full rounded-xl px-1 py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] transition-[opacity,transform] duration-300 ease-out origin-left"
                    style={{
                      opacity: targetOpacity,
                      transform: `scale(${targetScale.toFixed(4)}) translateY(${isActive ? (-pulse * 2.2).toFixed(2) : 0}px)`,
                    }}
                  >
                    <p
                      className={`font-display text-balance leading-[1.32] tracking-[-0.015em] ${
                        isActive
                          ? 'text-[clamp(1.38rem,2.6vw,1.95rem)] font-semibold text-[var(--text-primary)]'
                          : 'text-[clamp(1.12rem,1.9vw,1.45rem)] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isActive
                        ? words.map((word, wIdx) => {
                            const isSung = wIdx <= activeWordIndex;
                            const isCurrentWord = wIdx === activeWordIndex;
                            return (
                              <span
                                key={`${wIdx}-${word}`}
                                className={`inline-block transition-[opacity,transform] duration-200 ease-out ${
                                  hasSpaces ? 'mr-[0.28em]' : ''
                                }`}
                                style={{
                                  opacity: isSung ? 1 : 0.34,
                                  transform:
                                    isCurrentWord && isPlaying
                                      ? `translateY(${(-1.0 - pulse * 2.0).toFixed(2)}px) scale(${(1.01 + pulse * 0.03).toFixed(3)})`
                                      : 'translateY(0px) scale(1)',
                                }}
                              >
                                {word}
                              </span>
                            );
                          })
                        : line.text}
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
