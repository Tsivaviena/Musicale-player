import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  Mic2,
  Sparkles,
} from 'lucide-react';
import type { AudioMetrics, Playlist, Track } from '../types/music';
import { buildExtraCategoryCards, type ExtraHomeCategoryCard } from '../utils/dockMotion';
import { formatDuration } from '../utils/smartPlaylist';
import { M3_SPRING_BOUNCY } from '../utils/m3Motion';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface HomeViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  heroSpaceReserved?: boolean;
  playlists: Playlist[];
  isPlaying: boolean;
  metrics: AudioMetrics;
  smartPlaylists: Playlist[];
  onPlayTrack: (track: Track) => void;
  onTogglePlay: () => void;
  onToggleFavorite: (id: string) => void;
  onOpenPlaylist: (playlist: Playlist) => void;
  onOpenLibrary: (initialQuery?: string) => void;
  onOpenPlaylistsTab: () => void;
}

const CATEGORY_ICONS: Record<ExtraHomeCategoryCard['kind'], typeof Disc3> = {
  playlist: ListMusic,
  artist: Mic2,
  genre: Sparkles,
  album: Disc3,
};

const CATEGORY_TONES: Record<ExtraHomeCategoryCard['kind'], string> = {
  playlist: 'bg-[#ede9e0] dark:bg-[#23221e] text-[#2c2820] dark:text-[#ede7d9]',
  artist: 'bg-[#e6ece7] dark:bg-[#1c241f] text-[#1f3024] dark:text-[#d7e8dc]',
  genre: 'bg-[#e8e7ef] dark:bg-[#201f27] text-[#29253a] dark:text-[#dfdcf0]',
  album: 'bg-[#efe8e4] dark:bg-[#26201d] text-[#352620] dark:text-[#eeddd5]',
};

export const HomeView = memo(function HomeView({
  tracks,
  currentTrack,
  heroSpaceReserved = false,
  playlists,
  isPlaying,
  metrics,
  smartPlaylists,
  onPlayTrack,
  onTogglePlay,
  onToggleFavorite,
  onOpenPlaylist,
  onOpenLibrary,
  onOpenPlaylistsTab,
}: HomeViewProps) {
  const allRecentTracks = useMemo(
    () => [...tracks].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt),
    [tracks]
  );
  const quickMixes = smartPlaylists.slice(0, 6);
  const extraCategories = useMemo(
    () => buildExtraCategoryCards(tracks, playlists),
    [tracks, playlists]
  );

  const [cardsExpanded, setCardsExpanded] = useState(false);
  const [recentsExpanded, setRecentsExpanded] = useState(false);
  const visibleRecents = recentsExpanded ? allRecentTracks : allRecentTracks.slice(0, 5);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeSlide, setActiveSlide] = useState(0);

  // Dedicated pull handle touch tracking (never steals horizontal carousel or vertical scroll!)
  const handleStartYRef = useRef<number | null>(null);
  const recentsStartYRef = useRef<number | null>(null);

  const handleCarouselScroll = useCallback(() => {
    const container = carouselRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const center = containerRect.left + containerRect.width * 0.42;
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

  const onExploreTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    handleStartYRef.current = e.touches[0].clientY;
  }, []);

  const onExploreTouchMove = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (handleStartYRef.current === null) return;
    const dy = e.touches[0].clientY - handleStartYRef.current;
    if (dy > 14 && !cardsExpanded) {
      setCardsExpanded(true);
      handleStartYRef.current = null;
    } else if (dy < -14 && cardsExpanded) {
      setCardsExpanded(false);
      handleStartYRef.current = null;
    }
  }, [cardsExpanded]);

  const onExploreTouchEnd = useCallback(() => {
    handleStartYRef.current = null;
  }, []);

  const onRecentsHandleTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    recentsStartYRef.current = e.touches[0].clientY;
  }, []);

  const onRecentsHandleTouchMove = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (recentsStartYRef.current === null) return;
    const dy = e.touches[0].clientY - recentsStartYRef.current;
    if (dy > 16 && !recentsExpanded) {
      setRecentsExpanded(true);
      recentsStartYRef.current = null;
    } else if (dy < -16 && recentsExpanded) {
      setRecentsExpanded(false);
      recentsStartYRef.current = null;
    }
  }, [recentsExpanded]);

  const onRecentsHandleTouchEnd = useCallback(() => {
    recentsStartYRef.current = null;
  }, []);

  const handleCategoryClick = (cat: ExtraHomeCategoryCard) => {
    if (cat.kind === 'playlist') {
      onOpenPlaylistsTab();
    } else {
      onOpenLibrary(cat.query);
    }
  };

  return (
    <motion.div
      initial={false}
      animate={{ paddingTop: heroSpaceReserved ? 92 : 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.7 }}
      className="flex flex-col gap-6 md:gap-10 md:!pt-0 select-none"
    >
      {/* Material 3 Expressive Full-Bleed Multi-Browse Carousel */}
      <section data-testid="home-cards-section">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h2 className="font-display text-[20px] sm:text-xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] whitespace-nowrap">
            Sélections
          </h2>
          <div className="flex items-center gap-3.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={() => setCardsExpanded((v) => !v)}
              data-testid="home-cards-expand-btn"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              {cardsExpanded ? 'Réduire' : 'Explorer'}
              <motion.span
                animate={{ rotate: cardsExpanded ? 180 : 0 }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                className="inline-flex"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </motion.span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onOpenLibrary()}
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Voir tout
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>

        {/* Mobile Full-Bleed Editorial Snap Carousel (zero pill badges, dark scrim, crisp white type) */}
        <div
          ref={carouselRef}
          data-no-tab-swipe="true"
          className="flex md:hidden gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-4 -mx-4 px-4 pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x"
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
                initial={{ opacity: 0, y: 16, scale: 0.94 }}
                animate={{
                  opacity: isFocused ? 1 : 0.86,
                  scale: isFocused ? 1 : 0.94,
                  y: isFocused ? 0 : 6,
                  rotateZ: isFocused ? 0 : idx > activeSlide ? 1.1 : -1.1,
                }}
                whileTap={{ scale: 0.92 }}
                transition={{
                  ...M3_SPRING_BOUNCY,
                  delay: Math.min(idx, 3) * 0.02,
                }}
                onClick={() => onOpenPlaylist(mix)}
                className={`snap-start shrink-0 text-left relative overflow-hidden rounded-[28px] h-[212px] cursor-pointer transition-shadow duration-300 ${
                  isFocused
                    ? 'w-[76%] shadow-[0_20px_40px_-18px_rgba(0,0,0,0.34)]'
                    : 'w-[58%] shadow-[0_10px_24px_-16px_rgba(0,0,0,0.22)]'
                }`}
              >
                <div className="absolute inset-0 pointer-events-none">
                  <ArtworkCover
                    src={mix.coverUrl ?? null}
                    alt={mix.name}
                    roundedClass="rounded-[28px]"
                    className="w-full h-full"
                    priority={idx < 2}
                  />
                </div>
                {/* Rich editorial bottom scrim */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/84 via-black/30 to-black/5 pointer-events-none"
                />
                <div className="relative z-10 h-full flex flex-col justify-end p-4 min-w-0">
                  <p className="font-display text-[18px] font-semibold tracking-[-0.02em] text-white leading-tight truncate drop-shadow-xs">
                    {mix.name}
                  </p>
                  <p className="text-[12px] text-white/85 truncate mt-1 leading-snug">
                    {mix.trackIds.length} titre{mix.trackIds.length > 1 ? 's' : ''} · {mix.description}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Dedicated M3 Pull-to-Explore Strip (works reliably via pull-down OR tap!) */}
        <div
          className="md:hidden mt-2.5 flex flex-col items-center gap-2 touch-pan-y"
          onTouchStart={onExploreTouchStart}
          onTouchMove={onExploreTouchMove}
          onTouchEnd={onExploreTouchEnd}
        >
          {/* Minimal Material 3 carousel indicator dots */}
          <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
            {quickMixes.map((mix, idx) => {
              const active = idx === activeSlide;
              return (
                <motion.span
                  key={mix.id}
                  animate={{
                    width: active ? 22 : 6,
                    opacity: active ? 0.88 : 0.24,
                  }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  className="h-1.5 rounded-full bg-[var(--text-primary)]"
                />
              );
            })}
          </div>

          {extraCategories.length > 0 && (
            <button
              type="button"
              onClick={() => setCardsExpanded((v) => !v)}
              data-testid="home-explore-handle"
              className="w-full py-2 flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span className="h-[3px] w-8 rounded-full bg-[var(--border-strong)] mr-1" aria-hidden="true" />
              <span>{cardsExpanded ? 'Masquer Explorer' : 'Tirer ou toucher pour Explorer'}</span>
              <motion.span
                animate={{ rotate: cardsExpanded ? 180 : 0 }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                className="inline-flex"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </motion.span>
            </button>
          )}
        </div>

        {/* Desktop full-bleed editorial grid */}
        <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {quickMixes.slice(0, 4).map((mix, idx) => (
            <motion.button
              key={mix.id}
              type="button"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={{ y: -5, scale: 1.015 }}
              whileTap={{ scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26, delay: idx * 0.04 }}
              onClick={() => onOpenPlaylist(mix)}
              className="group relative text-left overflow-hidden rounded-[26px] aspect-[4/3] shadow-[0_14px_34px_-18px_rgba(0,0,0,0.28)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <div className="absolute inset-0 pointer-events-none">
                <ArtworkCover
                  src={mix.coverUrl ?? null}
                  alt={mix.name}
                  roundedClass="rounded-[26px]"
                  className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                />
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/84 via-black/26 to-transparent pointer-events-none"
              />
              <div className="relative z-10 h-full flex flex-col justify-end p-4 min-w-0">
                <p className="font-display text-[17px] font-semibold text-white truncate">
                  {mix.name}
                </p>
                <p className="text-[12px] text-white/80 truncate mt-0.5">
                  {mix.trackIds.length} titre{mix.trackIds.length > 1 ? 's' : ''} · {mix.description}
                </p>
              </div>
            </motion.button>
          ))}
        </div>

        {/* Tonal Material 3 Expressive 2x2 Bento Discovery Grid (Playlists, Artistes, Genres, Albums) */}
        <AnimatePresence initial={false}>
          {cardsExpanded && extraCategories.length > 0 && (
            <motion.div
              key="extra-discovery-cards"
              data-testid="home-extra-cards"
              initial={{ opacity: 0, height: 0, y: -10 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 390, damping: 32 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2.5 md:pt-5">
                {extraCategories.map((cat, idx) => {
                  const Icon = CATEGORY_ICONS[cat.kind];
                  const tone = CATEGORY_TONES[cat.kind];
                  return (
                    <motion.button
                      key={cat.id}
                      type="button"
                      initial={{ opacity: 0, y: 20, scale: 0.86, rotate: idx % 2 === 0 ? -2.2 : 2.2 }}
                      animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                      whileTap={{ scale: 0.91 }}
                      transition={{
                        ...M3_SPRING_BOUNCY,
                        delay: idx * 0.045,
                      }}
                      onClick={() => handleCategoryClick(cat)}
                      className={`flex flex-col justify-between gap-4 p-4 rounded-[24px] text-left cursor-pointer transition-transform ${tone}`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-5 w-5 opacity-85 stroke-[1.9]" aria-hidden="true" />
                        <span className="font-display text-[20px] font-semibold tabular-nums leading-none opacity-85">
                          {cat.count}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-[15px] font-semibold leading-tight truncate">
                          {cat.title}
                        </p>
                        <p className="text-[11.5px] opacity-70 truncate mt-0.5">
                          {cat.subtitle}
                        </p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Expressive rounded Recents list — tap or pull header to reveal ALL recently played tracks */}
      <section data-testid="home-recents-section">
        <div
          className="flex items-center justify-between mb-3 touch-pan-y"
          onTouchStart={onRecentsHandleTouchStart}
          onTouchMove={onRecentsHandleTouchMove}
          onTouchEnd={onRecentsHandleTouchEnd}
        >
          <h2 className="font-display text-[20px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Récents
          </h2>
          <div className="flex items-center gap-3.5">
            {allRecentTracks.length > 5 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => setRecentsExpanded((v) => !v)}
                data-testid="home-recents-expand-btn"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
              >
                {recentsExpanded ? 'Réduire' : `Tout (${allRecentTracks.length})`}
                <motion.span
                  animate={{ rotate: recentsExpanded ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  className="inline-flex"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </motion.span>
              </motion.button>
            )}
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onOpenLibrary()}
              className="text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Bibliothèque
            </motion.button>
          </div>
        </div>

        <div className="rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 divide-y divide-[var(--border-subtle)]">
          {visibleRecents.map((track) => {
            const active = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                className={`group flex items-center gap-3 py-2.5 px-2.5 rounded-[20px] transition-colors ${
                  active ? 'bg-[var(--bg-surface-muted)]/75' : 'hover:bg-[var(--bg-surface-muted)]/45'
                }`}
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.965 }}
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
                      {track.artist}
                      {track.album && !/^music$/i.test(track.album.trim())
                        ? ` · ${track.album}`
                        : ''}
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
              </div>
            );
          })}
        </div>
      </section>
    </motion.div>
  );
});
