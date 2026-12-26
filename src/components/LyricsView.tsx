import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlignLeft,
  ArrowDown,
  ClipboardPaste,
  ExternalLink,
  FileText,
  Mic2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AudioMetrics,
  LyricsData,
  LyricsDisplayStyle,
  LyricsMode,
  RhythmIntensity,
  Track,
} from '../types/music';
import { audioEngine } from '../utils/audioEngine';
import {
  computeKaraokeWordFills,
  findActiveLyricIndex,
} from '../utils/lyricsEngine';
import {
  buildDefaultSearchQuery,
  buildGeniusLyricsUrl,
  buildGoogleLyricsUrl,
  buildParolesNetUrl,
} from '../utils/onlineLyricsClient';

interface LyricsViewProps {
  track: Track;
  lyrics: LyricsData | null;
  lyricsEnabled: boolean;
  lyricsMode: LyricsMode;
  lyricsDisplayStyle: LyricsDisplayStyle;
  lyricsOffsetSec: number;
  rhythmIntensity: RhythmIntensity;
  currentTime: number;
  isPlaying: boolean;
  metrics: AudioMetrics;
  isLoading: boolean;
  errorMessage: string | null;
  isOnline: boolean;
  onSeek: (time: number) => void;
  onSearchOnline: (allowGenerate: boolean, customQuery?: string) => void;
  onGenerateOffline: () => void;
  onImportLrc: (file: File) => void;
  onPasteLyrics: (rawText: string) => void;
  onUpdateLyricsSettings: (patch: {
    lyricsDisplayStyle?: LyricsDisplayStyle;
    lyricsOffsetSec?: number;
  }) => void;
  onOpenSettings: () => void;
}

const INTENSITY_FACTOR: Record<RhythmIntensity, number> = {
  subtle: 0.45,
  balanced: 1,
  expressive: 1.6,
};

function clampOffset(next: number): number {
  return Math.round(Math.max(-5, Math.min(5, next)) * 10) / 10;
}

function formatOffsetLabel(offset: number): string {
  if (Math.abs(offset) < 0.05) return '0.0s';
  return `${offset > 0 ? '+' : ''}${offset.toFixed(1)}s`;
}

export const LyricsView = memo(function LyricsView({
  track,
  lyrics,
  lyricsEnabled,
  lyricsMode,
  lyricsDisplayStyle,
  lyricsOffsetSec,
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
  onPasteLyrics,
  onUpdateLyricsSettings,
  onOpenSettings,
}: LyricsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const userScrollTimerRef = useRef<number | null>(null);

  const [showSearchBar, setShowSearchBar] = useState(false);
  const [showSyncBar, setShowSyncBar] = useState(false);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const [liveTime, setLiveTime] = useState(currentTime);
  const [searchQuery, setSearchQuery] = useState(() =>
    buildDefaultSearchQuery(track.title, track.artist, track.fileName)
  );
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  useEffect(() => {
    setSearchQuery(buildDefaultSearchQuery(track.title, track.artist, track.fileName));
    setShowSearchBar(false);
    setIsUserScrolling(false);
  }, [track.id, track.title, track.artist, track.fileName]);

  // Keep live karaoke sweep silky smooth at ~60fps while playing
  useEffect(() => {
    if (!isPlaying || !lyricsEnabled) {
      setLiveTime(currentTime);
      return;
    }

    let rafId = 0;
    const tick = () => {
      const snap = audioEngine.getPlaybackSnapshot();
      setLiveTime(snap.currentTime);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, lyricsEnabled, currentTime]);

  useEffect(() => {
    return () => {
      if (userScrollTimerRef.current !== null) {
        window.clearTimeout(userScrollTimerRef.current);
      }
    };
  }, []);

  const pauseAutoScrollBriefly = useCallback(() => {
    setIsUserScrolling(true);
    if (userScrollTimerRef.current !== null) {
      window.clearTimeout(userScrollTimerRef.current);
    }
    userScrollTimerRef.current = window.setTimeout(() => {
      setIsUserScrolling(false);
    }, 4000);
  }, []);

  const lines = lyrics?.lines ?? [];
  const effectiveTime = Math.max(0, liveTime + lyricsOffsetSec);
  const activeIdx = findActiveLyricIndex(lines, effectiveTime);
  const intensity = INTENSITY_FACTOR[rhythmIntensity];
  const pulse = isPlaying ? metrics.beatPulse * intensity : 0;
  const googleUrl = buildGoogleLyricsUrl(
    track.title,
    track.artist,
    track.fileName,
    searchQuery
  );
  const geniusUrl = buildGeniusLyricsUrl(
    track.title,
    track.artist,
    track.fileName,
    searchQuery
  );
  const parolesNetUrl = buildParolesNetUrl(
    track.title,
    track.artist,
    track.fileName,
    searchQuery
  );

  const scrollToActiveLine = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      if (activeIdx < 0) return;
      const el = lineRefs.current[activeIdx];
      const container = containerRef.current;
      if (!el || !container) return;

      const anchorRatio = lyricsDisplayStyle === 'karaoke' ? 0.36 : 0.3;
      const targetTop = el.offsetTop - container.clientHeight * anchorRatio + el.clientHeight * 0.5;
      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior,
      });
    },
    [activeIdx, lyricsDisplayStyle]
  );

  useEffect(() => {
    if (!lyricsEnabled || activeIdx < 0 || isUserScrolling) return;
    scrollToActiveLine('smooth');
  }, [activeIdx, lyricsEnabled, track.id, lyricsDisplayStyle, isUserScrolling, scrollToActiveLine]);

  const submitCustomSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = searchQuery.trim();
    onSearchOnline(true, cleaned || undefined);
  };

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
    <div className="relative flex flex-col h-full min-h-0">
      {/* Clean lyrics toolbar */}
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

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSyncBar((s) => !s)}
              aria-label="Ajuster la synchronisation des paroles"
              className={`inline-flex items-center justify-center h-8 w-8 rounded-full transition-colors cursor-pointer ${
                showSyncBar || Math.abs(lyricsOffsetSec) >= 0.05
                  ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowSearchBar((s) => !s)}
              aria-label="Modifier la recherche de paroles"
              className={`inline-flex items-center justify-center h-8 w-8 rounded-full transition-colors cursor-pointer ${
                showSearchBar
                  ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              aria-label="Coller des paroles"
              className="inline-flex items-center justify-center h-8 w-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Importer un fichier LRC"
              className="inline-flex items-center justify-center h-8 w-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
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
        </div>

        {/* Display mode switcher + quick actions */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto touch-pan-x">
          <div className="inline-flex p-0.5 rounded-full bg-[var(--bg-surface-muted)] shrink-0">
            {(
              [
                { id: 'karaoke', label: 'Karaoké', icon: Mic2 },
                { id: 'text', label: 'Texte', icon: AlignLeft },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = lyricsDisplayStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateLyricsSettings({ lyricsDisplayStyle: opt.id })}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="lyrics-display-style-pill"
                      transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 h-3 w-3" />
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isOnline && lyricsMode !== 'offline' && (
              <button
                type="button"
                disabled={isLoading}
                onClick={() =>
                  onSearchOnline(true, showSearchBar ? searchQuery.trim() || undefined : undefined)
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
                Rechercher
              </button>
            )}
            <button
              type="button"
              disabled={isLoading}
              onClick={onGenerateOffline}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Hors ligne
            </button>
          </div>
        </div>

        {/* Adjustable timing offset stepper */}
        <AnimatePresence>
          {showSyncBar && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              data-no-sheet-drag="true"
              className="overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11.5px] text-[var(--text-secondary)]">
                  Progression
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Retarder les paroles de 0,5 seconde"
                    onClick={() =>
                      onUpdateLyricsSettings({ lyricsOffsetSec: clampOffset(lyricsOffsetSec - 0.5) })
                    }
                    className="h-7 w-7 rounded-full flex items-center justify-center bg-[var(--bg-surface-muted)] text-[var(--text-primary)] cursor-pointer active:scale-92 transition-transform"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[46px] text-center text-[11.5px] font-mono tabular-nums text-[var(--text-primary)]">
                    {formatOffsetLabel(lyricsOffsetSec)}
                  </span>
                  <button
                    type="button"
                    aria-label="Avancer les paroles de 0,5 seconde"
                    onClick={() =>
                      onUpdateLyricsSettings({ lyricsOffsetSec: clampOffset(lyricsOffsetSec + 0.5) })
                    }
                    className="h-7 w-7 rounded-full flex items-center justify-center bg-[var(--bg-surface-muted)] text-[var(--text-primary)] cursor-pointer active:scale-92 transition-transform"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {Math.abs(lyricsOffsetSec) >= 0.05 && (
                    <button
                      type="button"
                      aria-label="Réinitialiser la synchronisation"
                      onClick={() => onUpdateLyricsSettings({ lyricsOffsetSec: 0 })}
                      className="h-7 w-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {(showSearchBar || (errorMessage && lines.length === 0)) && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              onSubmit={submitCustomSearch}
              data-no-sheet-drag="true"
              className="overflow-hidden"
            >
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Artiste - Titre"
                  aria-label="Recherche manuelle des paroles"
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                />
                <button
                  type="submit"
                  disabled={isLoading || !isOnline}
                  className="px-3.5 py-2 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Chercher
                </button>
              </div>
              {isOnline && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  <a
                    href={geniusUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-muted)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Genius
                  </a>
                  <a
                    href={parolesNetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-muted)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Paroles.net
                  </a>
                  <a
                    href={googleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-muted)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Google
                  </a>
                </div>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      {errorMessage && (
        <div
          data-no-sheet-drag="true"
          className="mt-3 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-muted)] text-xs text-[var(--text-secondary)] shrink-0 flex flex-col gap-2"
        >
          <span>{errorMessage}</span>
          <div className="flex flex-wrap items-center gap-2">
            {isOnline && (
              <>
                <a
                  href={geniusUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)] hover:opacity-85 transition-opacity"
                >
                  <ExternalLink className="h-3 w-3" />
                  Genius
                </a>
                <a
                  href={parolesNetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)] hover:opacity-85 transition-opacity"
                >
                  <ExternalLink className="h-3 w-3" />
                  Paroles.net
                </a>
                <a
                  href={googleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)] hover:opacity-85 transition-opacity"
                >
                  <ExternalLink className="h-3 w-3" />
                  Google
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)] hover:opacity-85 transition-opacity cursor-pointer"
            >
              <ClipboardPaste className="h-3 w-3" />
              Coller des paroles
            </button>
          </div>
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
            Recherche sur les catalogues de paroles…
          </p>
        </div>
      ) : lines.length === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 text-center px-4 py-10">
          <FileText className="h-9 w-9 text-[var(--text-muted)] stroke-[1.35] mb-3.5" />
          <p className="text-base font-medium text-[var(--text-primary)]">
            Aucune parole enregistrée
          </p>
          <p className="text-sm text-[var(--text-secondary)] mt-1.5 max-w-sm">
            Lancez une recherche automatique multi-sources ou créez des paroles originales hors ligne adaptées au tempo.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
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
                onClick={() => onSearchOnline(true, searchQuery.trim() || undefined)}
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
          onTouchStart={pauseAutoScrollBriefly}
          onWheel={pauseAutoScrollBriefly}
          className="relative flex-1 min-h-0 overflow-y-auto soft-scroll py-12 pr-2"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
          }}
        >
          {lyricsDisplayStyle === 'karaoke' ? (
            <div className="flex flex-col gap-5 pb-24" data-testid="lyrics-karaoke-mode">
              {lines.map((line, index) => {
                const distance = index - activeIdx;
                const isActive = distance === 0;
                const isPast = distance < 0;
                const absDist = Math.abs(distance);
                const hasSpaces = line.text.includes(' ');

                const karaoke = isActive
                  ? computeKaraokeWordFills(line, lines[index + 1], effectiveTime, track.duration)
                  : null;

                const targetScale = isActive
                  ? 1 + pulse * 0.022
                  : absDist === 1
                  ? 0.96
                  : 0.93;
                const targetOpacity = isActive
                  ? 1
                  : isPast
                  ? Math.max(0.26, 0.48 - absDist * 0.08)
                  : Math.max(0.3, 0.62 - absDist * 0.1);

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
                      onClick={() => {
                        setIsUserScrolling(false);
                        onSeek(Math.max(0, line.time - lyricsOffsetSec));
                      }}
                      className="group text-left w-full rounded-xl px-1 py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] transition-[opacity,transform] duration-300 ease-out origin-left"
                      style={{
                        opacity: targetOpacity,
                        transform: `scale(${targetScale.toFixed(4)}) translateY(${isActive ? (-pulse * 1.8).toFixed(2) : 0}px)`,
                      }}
                    >
                      <p
                        className={`font-display text-balance leading-[1.34] tracking-[-0.018em] ${
                          isActive
                            ? 'text-[clamp(1.42rem,2.7vw,2rem)] font-bold'
                            : 'text-[clamp(1.12rem,1.9vw,1.44rem)] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {isActive && karaoke
                          ? karaoke.words.map((word, wIdx) => {
                              const fill = karaoke.fills[wIdx] ?? 0;
                              const pct = Math.max(0, Math.min(100, fill * 100));
                              const isCurrentWord = wIdx === karaoke.activeWordIndex && fill > 0 && fill < 1;
                              return (
                                <span
                                  key={`${wIdx}-${word}`}
                                  className={`karaoke-word inline-block transition-transform duration-150 ease-out ${
                                    hasSpaces ? 'mr-[0.28em]' : ''
                                  }`}
                                  style={{
                                    backgroundImage: `linear-gradient(90deg, var(--text-primary) 0%, var(--text-primary) ${pct.toFixed(1)}%, var(--text-muted) ${Math.min(100, pct + 8).toFixed(1)}%, var(--text-muted) 100%)`,
                                    backgroundSize: '100% 100%',
                                    opacity: fill > 0 ? 1 : 0.42,
                                    transform:
                                      isCurrentWord && isPlaying
                                        ? `translateY(${(-1.2 - pulse * 1.6).toFixed(2)}px)`
                                        : 'translateY(0px)',
                                  }}
                                >
                                  {word}
                                </span>
                              );
                            })
                          : line.text}
                      </p>
                      {isActive && karaoke && (
                        <div className="mt-2 h-[2px] w-24 rounded-full bg-[var(--border-subtle)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--text-primary)]/70 origin-left"
                            style={{ transform: `scaleX(${karaoke.lineProgress.toFixed(4)})` }}
                          />
                        </div>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Readable teleprompter Text mode with soft active highlight */
            <div className="flex flex-col gap-2.5 pb-24 max-w-xl" data-testid="lyrics-text-mode">
              {lines.map((line, index) => {
                const isActive = index === activeIdx;
                const isPast = index < activeIdx;
                return (
                  <div key={`${line.time}-${index}`} className="flex flex-col gap-1">
                    {line.section && (
                      <span className="mt-3 mb-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)] px-2">
                        {line.section}
                      </span>
                    )}
                    <button
                      ref={(node) => {
                        lineRefs.current[index] = node;
                      }}
                      type="button"
                      onClick={() => {
                        setIsUserScrolling(false);
                        onSeek(Math.max(0, line.time - lyricsOffsetSec));
                      }}
                      className={`text-left w-full px-3 py-1.5 rounded-xl transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] font-semibold'
                          : isPast
                          ? 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="text-[15.5px] leading-[1.58] tracking-[-0.005em]">
                        {line.text}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Subtle « Suivre » resume button when user scrolls manually */}
      <AnimatePresence>
        {isUserScrolling && lines.length > 0 && (
          <motion.button
            key="resume-follow-btn"
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            onClick={() => {
              setIsUserScrolling(false);
              scrollToActiveLine('smooth');
            }}
            className="absolute bottom-4 right-3 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-xs font-medium shadow-md cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            Suivre
          </motion.button>
        )}
      </AnimatePresence>

      {/* Paste lyrics modal (supports plain text or LRC copied from Google) */}
      <AnimatePresence>
        {showPasteModal && (
          <motion.div
            key="paste-lyrics-modal"
            data-no-sheet-drag="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Coller des paroles"
          >
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setShowPasteModal(false)}
              className="absolute inset-0 bg-black/35 dark:bg-black/55 cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="relative z-10 w-full sm:max-w-md p-5 pb-[max(1.5rem,var(--safe-bottom))] sm:pb-5 rounded-t-[28px] sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[0_20px_56px_rgba(0,0,0,0.22)] flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Coller des paroles
                </p>
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  aria-label="Fermer"
                  className="h-8 w-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Collez du texte simple ou un format LRC avec horodatages : il sera synchronisé et enregistré hors ligne.
              </p>
              <textarea
                rows={7}
                value={pasteDraft}
                onChange={(e) => setPasteDraft(e.target.value)}
                placeholder="Collez les paroles ici…"
                className="w-full rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)] resize-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={!pasteDraft.trim()}
                  onClick={() => {
                    onPasteLyrics(pasteDraft);
                    setPasteDraft('');
                    setShowPasteModal(false);
                  }}
                  className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] disabled:opacity-50 cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
