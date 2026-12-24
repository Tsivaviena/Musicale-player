import { motion } from 'framer-motion';
import { Heart, Pause, Play, Plus } from 'lucide-react';
import type { AudioMetrics, Playlist, Track } from '../types/music';
import { formatDuration } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface HomeViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  metrics: AudioMetrics;
  smartPlaylists: Playlist[];
  onPlayTrack: (track: Track) => void;
  onTogglePlay: () => void;
  onToggleFavorite: (id: string) => void;
  onOpenPlaylist: (playlist: Playlist) => void;
  onOpenLibrary: () => void;
  onOpenPlayer: () => void;
  onImportAudio: () => void;
}

export function HomeView({
  tracks,
  currentTrack,
  isPlaying,
  metrics,
  smartPlaylists,
  onPlayTrack,
  onTogglePlay,
  onToggleFavorite,
  onOpenPlaylist,
  onOpenLibrary,
  onOpenPlayer,
  onImportAudio,
}: HomeViewProps) {
  const featured = currentTrack ?? tracks[0];
  const recentTracks = [...tracks].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, 4);
  const quickMixes = smartPlaylists.slice(0, 4);

  return (
    <div className="flex flex-col gap-10 md:gap-12">
      {/* Calm Featured Listening Hero */}
      {featured && (
        <section className="relative overflow-hidden rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <div className="absolute inset-0 ambient-wash pointer-events-none" />
          <div className="relative grid grid-cols-1 md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_320px] items-stretch gap-6 p-6 md:p-9">
            <div className="flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Reprendre l’écoute
                </p>
                <h1 className="font-display text-[clamp(2rem,4vw,3.1rem)] font-semibold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)] mt-2 text-balance">
                  {featured.title}
                </h1>
                <p className="text-[15px] text-[var(--text-secondary)] mt-2">
                  {featured.artist} · {featured.album} · {formatDuration(featured.duration)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (currentTrack?.id === featured.id) {
                      onTogglePlay();
                    } else {
                      onPlayTrack(featured);
                    }
                  }}
                  className="inline-flex items-center gap-2.5 px-5 py-3 rounded-full text-sm font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                >
                  {isPlaying && currentTrack?.id === featured.id ? (
                    <>
                      <Pause className="h-4 w-4 fill-current" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Écouter
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenPlayer}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-full text-sm font-medium text-[var(--text-primary)] bg-[var(--bg-surface-muted)] hover:opacity-85 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  Paroles
                </button>
                <button
                  type="button"
                  onClick={onImportAudio}
                  className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-full text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  Importer
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenPlayer}
              aria-label={`Ouvrir la pochette de ${featured.title}`}
              className="group relative aspect-square w-full max-w-[300px] md:max-w-none mx-auto rounded-2xl overflow-hidden shadow-[0_18px_42px_rgba(0,0,0,0.12)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <ArtworkCover
                src={featured.artworkUrl}
                alt={featured.title}
                fallbackHue={featured.fallbackHue}
                roundedClass="rounded-2xl"
                className="w-full h-full"
                priority
              />
            </button>
          </div>
        </section>
      )}

      {/* Smart Mixes */}
      <section>
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Sélections automatiques
          </h2>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Voir tout
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
          {quickMixes.map((mix, idx) => (
            <motion.button
              key={mix.id}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.04 }}
              onClick={() => onOpenPlaylist(mix)}
              className="group text-left flex flex-col gap-2.5 p-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <ArtworkCover
                src={mix.coverUrl ?? null}
                alt={mix.name}
                roundedClass="rounded-xl"
                className="w-full aspect-square"
              />
              <div className="min-w-0 px-0.5 pb-0.5">
                <p className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                  {mix.name}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                  {mix.trackIds.length} titres
                </p>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Recently played list */}
      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Récents
          </h2>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Bibliothèque
          </button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
          {recentTracks.map((track) => {
            const active = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                className="group flex items-center gap-3.5 py-3 px-2 -mx-2 rounded-xl hover:bg-[var(--bg-surface)]/80 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => (active ? onTogglePlay() : onPlayTrack(track))}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <ArtworkCover
                    src={track.artworkUrl}
                    alt={track.title}
                    fallbackHue={track.fallbackHue}
                    roundedClass="rounded-xl"
                    className="w-12 h-12"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[14px] truncate ${
                        active ? 'font-semibold text-[var(--text-primary)]' : 'font-medium text-[var(--text-primary)]'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-[12.5px] text-[var(--text-secondary)] truncate mt-0.5">
                      {track.artist} · {track.album}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {active && (
                    <WaveformBars
                      bars={metrics.bars}
                      count={4}
                      isPlaying={isPlaying}
                      className="h-3.5 gap-[2px] text-[var(--text-primary)] mr-1"
                    />
                  )}
                  <span className="hidden sm:inline text-[12px] font-mono tabular-nums text-[var(--text-muted)] w-10 text-right">
                    {formatDuration(track.duration)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(track.id)}
                    aria-label={
                      track.favorite
                        ? `Retirer ${track.title} des favoris`
                        : `Ajouter ${track.title} aux favoris`
                    }
                    className="h-10 w-10 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        track.favorite ? 'fill-current text-[var(--text-primary)]' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
