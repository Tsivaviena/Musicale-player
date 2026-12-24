import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
} from 'lucide-react';
import type {
  AppSettings,
  AudioMetrics,
  AudioProfile,
  LyricsData,
  RepeatMode,
  Track,
} from '../types/music';
import { formatDuration } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';
import { LyricsView } from './LyricsView';
import { WaveformBars } from './WaveformBars';

interface NowPlayingSheetProps {
  open: boolean;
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
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (id: string) => void;
  onSelectTrack: (track: Track) => void;
  onSearchLyricsOnline: (allowGenerate: boolean) => void;
  onGenerateLyricsOffline: () => void;
  onImportLrc: (file: File) => void;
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
  onUpdateSettings,
  onSetSleepTimer,
  onOpenSettings,
}: NowPlayingSheetProps) {
  const [rightTab, setRightTab] = useState<'lyrics' | 'queue'>(
    settings.lyricsEnabled ? 'lyrics' : 'queue'
  );
  const [mobilePane, setMobilePane] = useState<'player' | 'lyrics' | 'queue'>('player');
  const [showAudioMenu, setShowAudioMenu] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const progress = track && track.duration > 0 ? Math.max(0, Math.min(1, currentTime / track.duration)) : 0;
  const beatScale = isPlaying ? 1 + metrics.beatPulse * 0.022 : 1;

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Lecture en cours : ${track.title}`}
          initial={{ y: '100%', opacity: 0.6 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.5 }}
          transition={
            settings.fluidTransitions
              ? { type: 'spring', stiffness: 320, damping: 34, mass: 0.9 }
              : { duration: 0.2 }
          }
          className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
        >
          {/* Soft artwork-tinted atmospheric wash */}
          <div className="absolute inset-0 ambient-wash pointer-events-none" />

          {/* Header bar */}
          <header className="relative z-10 flex items-center justify-between px-4 md:px-10 h-14 md:h-16 shrink-0">
            <button
              type="button"
              onClick={onClose}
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
                {track.album}
              </p>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAudioMenu((s) => !s)}
                aria-label="Options audio et minuterie"
                className="h-11 w-11 -mr-2 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="h-4.5 w-4.5" />
              </button>

              <AnimatePresence>
                {showAudioMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-72 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[0_18px_48px_rgba(0,0,0,0.14)] z-30"
                  >
                    <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                      Profil acoustique
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 mb-4">
                      {EQ_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateSettings({ audioProfile: opt.id })}
                          className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
                          className={`py-1.5 rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer ${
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
                          className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
                )}
              </AnimatePresence>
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

              {/* Scrubber */}
              <div className="mt-5">
                <div className="relative h-5 flex items-center">
                  <div className="w-full h-[3.5px] rounded-full bg-[var(--border-strong)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--text-primary)] rounded-full origin-left"
                      style={{ transform: `scaleX(${progress})` }}
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Position de lecture"
                    min={0}
                    max={Math.max(1, track.duration)}
                    step={0.1}
                    value={Math.min(track.duration, currentTime)}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    className="tucana-range absolute inset-0 w-full"
                  />
                </div>
                <div className="flex items-center justify-between text-[11.5px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                  <span>{formatDuration(currentTime)}</span>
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
                        onOpenSettings={() => {
                          onClose();
                          onOpenSettings();
                        }}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="queue-panel"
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
                                  {item.artist} · {item.album}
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
        </motion.div>
      )}
    </AnimatePresence>
  );
}
