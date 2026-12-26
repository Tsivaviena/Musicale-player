import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Heart, Pause, Play } from 'lucide-react';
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
}

export const HomeView = memo(function HomeView({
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
}: HomeViewProps) {
  const featured = currentTrack ?? tracks[0];
  const recentTracks = [...tracks].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, 5);
  const quickMixes = smartPlaylists.slice(0, 6);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeSlide, setActiveSlide] = useState(0);

  // Material 3 Expressive scroll-linked focus & gentle tapering on mobile carousel
  const handleCarouselScroll = useCallback(() => {
    const container = carouselRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const center = containerRect.left + containerRect.width * 0.44;
    let closestIdx = 0;
    let closestDist = Infinity;

    cardRefs.current.forEach((card, idx) => {
      if (!card) return;
      const rect = card.getBoundingClientRect();
      const cardCenter = rect.left + rect.width * 0.5;
      const dist = Math.abs(cardCenter - center);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = idx;
      }
    });

    setActiveSlide(closestIdx);
  }, []);

  useEffect(() => {
    const container = carouselRef.current;
    if (!container) return;
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        handleCarouselScroll();
        rafId = 0;
      });
    };
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [handleCarouselScroll]);

  const beatScale = isPlaying && currentTrack?.id === featured?.id ? 1 + metrics.beatPulse * 0.025 : 1;

  return (
    <div className="flex flex-col gap-9 md:gap-12">
      {/* Expressive Material 3 Featured Hero Card */}
      {featured && (
        <motion.section
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.78 }}
          className="relative overflow-hidden rounded-[32px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[0_14px_40px_-20px_rgba(0,0,0,0.16)]"
        >
          <div className="absolute inset-0 ambient-wash pointer-events-none" />
          <div className="relative grid grid-cols-1 md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_320px] items-stretch gap-6 p-6 md:p-9">
            <div className="flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {isPlaying && currentTrack?.id === featured.id
                      ? 'En lecture'
                      : 'Reprendre l’écoute'}
                  </span>
                  {isPlaying && currentTrack?.id === featured.id && (
                    <WaveformBars
                      bars={metrics.bars}
                      count={4}
                      isPlaying={isPlaying}
                      className="h-3 gap-[2px] text-[var(--text-primary)]"
                    />
                  )}
                </div>
                <h1 className="font-display text-[clamp(1.95rem,4.2vw,3.15rem)] font-semibold tracking-[-0.032em] leading-[1.06] text-[var(--text-primary)] mt-2.5 text-balance">
                  {featured.title}
                </h1>
                <p className="text-[14.5px] text-[var(--text-secondary)] mt-2">
                  {featured.artist} · {featured.album} · {formatDuration(featured.duration)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.93 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                  onClick={() => {
                    if (currentTrack?.id === featured.id) {
                      onTogglePlay();
                    } else {
                      onPlayTrack(featured);
                    }
                  }}
                  className="inline-flex items-center gap-2.5 px-5.5 py-3 rounded-full text-sm font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] shadow-[0_8px_22px_-10px_rgba(0,0,0,0.45)] cursor-pointer whitespace-nowrap"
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
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                  onClick={onOpenPlayer}
                  className="inline-flex items-center gap-2 px-4.5 py-3 rounded-full text-sm font-medium text-[var(--text-primary)] bg-[var(--bg-surface-muted)] cursor-pointer whitespace-nowrap"
                >
                  Paroles
                </motion.button>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              animate={{ scale: beatScale }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={onOpenPlayer}
              aria-label={`Ouvrir la pochette de ${featured.title}`}
              className="group relative aspect-square w-full max-w-[292px] md:max-w-none mx-auto rounded-[24px] overflow-hidden shadow-[0_22px_48px_-14px_rgba(0,0,0,0.22)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <ArtworkCover
                src={featured.artworkUrl}
                alt={featured.title}
                fallbackHue={featured.fallbackHue}
                roundedClass="rounded-[24px]"
                className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                priority
              />
            </motion.button>
          </div>
        </motion.section>
      )}

      {/* Material 3 Expressive Multi-Browse Carousel (mobile) / Grid (desktop) */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-semibold tracking-[-0.022em] text-[var(--text-primary)]">
            Sélections automatiques
          </h2>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Voir tout
            <ArrowRight className="h-3.5 w-3.5" />
          </motion.button>
        </div>

        {/* Mobile Expressive Snap Carousel */}
        <div
          ref={carouselRef}
          className="flex md:hidden gap-3.5 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x"
          data-testid="m3-home-carousel"
        >
          {quickMixes.map((mix, idx) => {
            const isFocused = idx === activeSlide;
            return (
              <motion.button
                key={mix.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                type="button"
                initial={{ opacity: 0, y: 14 }}
                animate={{
                  opacity: isFocused ? 1 : 0.84,
                  scale: isFocused ? 1 : 0.955,
                  y: 0,
                }}
                whileTap={{ scale: 0.93 }}
                transition={{
                  type: 'spring',
                  stiffness: 420,
                  damping: 32,
                  delay: idx * 0.03,
                }}
                onClick={() => onOpenPlaylist(mix)}
                className={`snap-start shrink-0 text-left relative overflow-hidden rounded-[26px] border cursor-pointer transition-shadow duration-300 ${
                  isFocused
                    ? 'w-[72%] bg-[var(--bg-surface)] border-[var(--border-strong)] shadow-[0_14px_34px_-14px_rgba(0,0,0,0.2)]'
                    : 'w-[60%] bg-[var(--bg-surface)] border-[var(--border-subtle)] shadow-xs'
                }`}
              >
                <div className="p-2.5 flex flex-col gap-2.5">
                  <div className="relative overflow-hidden rounded-[20px] h-[164px] w-full">
                    <ArtworkCover
                      src={mix.coverUrl ?? null}
                      alt={mix.name}
                      roundedClass="rounded-[20px]"
                      className="w-full h-full"
                    />
                    <span className="absolute bottom-2 left-2 px-2.5 py-1 rounded-full text-[10.5px] font-medium bg-black/50 text-white backdrop-blur-md">
                      {mix.trackIds.length} titres
                    </span>
                  </div>
                  <div className="px-1 pb-1 min-w-0">
                    <p className="font-display text-[15px] font-semibold text-[var(--text-primary)] truncate">
                      {mix.name}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                      {mix.description}
                    </p>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Minimal Material 3 carousel indicator dots (mobile) */}
        <div className="flex md:hidden items-center justify-center gap-1.5 mt-2" aria-hidden="true">
          {quickMixes.map((mix, idx) => {
            const active = idx === activeSlide;
            return (
              <motion.span
                key={mix.id}
                animate={{
                  width: active ? 20 : 6,
                  opacity: active ? 0.85 : 0.25,
                }}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="h-1.5 rounded-full bg-[var(--text-primary)]"
              />
            );
          })}
        </div>

        {/* Desktop clean expressive grid */}
        <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {quickMixes.slice(0, 4).map((mix, idx) => (
            <motion.button
              key={mix.id}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30, delay: idx * 0.04 }}
              onClick={() => onOpenPlaylist(mix)}
              className="group text-left flex flex-col gap-3 p-3.5 rounded-[26px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.18)] transition-shadow duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <div className="relative overflow-hidden rounded-[20px] aspect-square">
                <ArtworkCover
                  src={mix.coverUrl ?? null}
                  alt={mix.name}
                  roundedClass="rounded-[20px]"
                  className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
                <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/48 text-white backdrop-blur-md">
                  {mix.trackIds.length} titres
                </span>
              </div>
              <div className="min-w-0 px-0.5 pb-0.5">
                <p className="font-display text-[15px] font-semibold text-[var(--text-primary)] truncate">
                  {mix.name}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                  {mix.description}
                </p>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Expressive rounded Recents card */}
      <section>
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="font-display text-xl font-semibold tracking-[-0.022em] text-[var(--text-primary)]">
            Récents
          </h2>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onOpenLibrary}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Bibliothèque
          </motion.button>
        </div>

        <div className="rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 divide-y divide-[var(--border-subtle)]">
          {recentTracks.map((track, idx) => {
            const active = currentTrack?.id === track.id;
            return (
              <motion.div
                key={track.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: idx * 0.035 }}
                className={`group flex items-center gap-3 py-2.5 px-2.5 rounded-[20px] transition-colors ${
                  active ? 'bg-[var(--bg-surface-muted)]/75' : 'hover:bg-[var(--bg-surface-muted)]/45'
                }`}
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => (active ? onTogglePlay() : onPlayTrack(track))}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <ArtworkCover
                    src={track.artworkUrl}
                    alt={track.title}
                    fallbackHue={track.fallbackHue}
                    roundedClass="rounded-[14px]"
                    className="w-12 h-12 shadow-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[14px] truncate ${
                        active
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'font-medium text-[var(--text-primary)]'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-[12.5px] text-[var(--text-secondary)] truncate mt-0.5">
                      {track.artist} · {track.album}
                    </p>
                  </div>
                </motion.button>

                <div className="flex items-center gap-1.5 shrink-0">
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
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.84 }}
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
                  </motion.button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>
    </div>
  );
});
