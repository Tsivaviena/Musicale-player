import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import type { AudioMetrics, Playlist, Track } from '../types/music';
import { buildExtraCategoryCards, type ExtraHomeCategoryCard } from '../utils/dockMotion';
import { formatDuration } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface HomeViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  showHeroPlayer: boolean;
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
  onOpenPlayer: (origin?: 'hero' | 'dock') => void;
}

const CATEGORY_ICONS: Record<ExtraHomeCategoryCard['kind'], typeof Disc3> = {
  playlist: ListMusic,
  artist: Mic2,
  genre: Sparkles,
  album: Disc3,
};

export const HomeView = memo(function HomeView({
  tracks,
  currentTrack,
  showHeroPlayer,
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
  onOpenPlayer,
}: HomeViewProps) {
  const featured = currentTrack ?? tracks[0];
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

  // Pull-down gesture motion values for Hero -> Fullscreen Player
  const heroPullY = useMotionValue(0);
  const heroScale = useTransform(heroPullY, [0, 130], [1, 1.045]);
  const heroRadius = useTransform(heroPullY, [0, 130], [32, 22]);
  const heroStartRef = useRef<{ active: boolean; startX: number; startY: number } | null>(null);

  // Pull-down gesture motion values for Cards zone -> extra Playlists/Artistes/Genres cards
  const cardsPullY = useMotionValue(0);
  const cardsStartRef = useRef<{ active: boolean; startX: number; startY: number } | null>(null);

  // Pull-down gesture motion values for Récents zone -> ALL recently played tracks
  const recentsPullY = useMotionValue(0);
  const recentsStartRef = useRef<{ active: boolean; startX: number; startY: number } | null>(null);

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

  // Hero card pull-down handlers -> expand music into fullscreen player
  const onHeroPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button[aria-label*="pause"], button[aria-label*="Lire"]')) {
      return;
    }
    heroStartRef.current = { active: true, startX: e.clientX, startY: e.clientY };
  }, []);

  const onHeroPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const st = heroStartRef.current;
      if (!st?.active) return;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12) {
        st.active = false;
        animate(heroPullY, 0, { type: 'spring', stiffness: 420, damping: 32 });
        return;
      }
      if (dy > 6) {
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }
        } catch {
          // Ignore browsers refusing capture
        }
        const damped = Math.min(130, dy * 0.62);
        heroPullY.set(damped);
      }
    },
    [heroPullY]
  );

  const onHeroPointerEnd = useCallback(
    (e?: React.PointerEvent<HTMLElement>) => {
      const st = heroStartRef.current;
      if (!st?.active) return;
      st.active = false;
      if (e) {
        try {
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture?.(e.pointerId);
          }
        } catch {
          // Ignore
        }
      }
      const pulled = heroPullY.get();
      animate(heroPullY, 0, { type: 'spring', stiffness: 540, damping: 32 });
      if (pulled >= 36) {
        onOpenPlayer('hero');
      }
    },
    [heroPullY, onOpenPlayer]
  );

  // Cards zone pull-down handlers -> toggle extra category cards
  const onCardsPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    cardsStartRef.current = { active: true, startX: e.clientX, startY: e.clientY };
  }, []);

  const onCardsPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const st = cardsStartRef.current;
      if (!st?.active) return;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 14) {
        st.active = false;
        animate(cardsPullY, 0, { type: 'spring', stiffness: 420, damping: 32 });
        return;
      }
      if (dy > 10 && !cardsExpanded) {
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }
        } catch {
          // Ignore
        }
        cardsPullY.set(Math.min(34, dy * 0.28));
      } else if (dy < -10 && cardsExpanded) {
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }
        } catch {
          // Ignore
        }
        cardsPullY.set(Math.max(-18, dy * 0.24));
      }
    },
    [cardsExpanded, cardsPullY]
  );

  const onCardsPointerEnd = useCallback(() => {
    const st = cardsStartRef.current;
    if (!st?.active) return;
    st.active = false;
    const val = cardsPullY.get();
    animate(cardsPullY, 0, { type: 'spring', stiffness: 420, damping: 30 });
    if (val >= 20) setCardsExpanded(true);
    else if (val <= -12) setCardsExpanded(false);
  }, [cardsPullY]);

  // Récents zone pull-down handlers -> reveal ALL recently played tracks
  const onRecentsPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    recentsStartRef.current = { active: true, startX: e.clientX, startY: e.clientY };
  }, []);

  const onRecentsPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const st = recentsStartRef.current;
      if (!st?.active) return;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 14) {
        st.active = false;
        animate(recentsPullY, 0, { type: 'spring', stiffness: 420, damping: 32 });
        return;
      }
      if (dy > 10 && !recentsExpanded) {
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }
        } catch {
          // Ignore
        }
        recentsPullY.set(Math.min(32, dy * 0.28));
      } else if (dy < -10 && recentsExpanded) {
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }
        } catch {
          // Ignore
        }
        recentsPullY.set(Math.max(-14, dy * 0.22));
      }
    },
    [recentsExpanded, recentsPullY]
  );

  const onRecentsPointerEnd = useCallback(() => {
    const st = recentsStartRef.current;
    if (!st?.active) return;
    st.active = false;
    const val = recentsPullY.get();
    animate(recentsPullY, 0, { type: 'spring', stiffness: 420, damping: 30 });
    if (val >= 18) setRecentsExpanded(true);
    else if (val <= -10) setRecentsExpanded(false);
  }, [recentsPullY]);

  const handleCategoryClick = (cat: ExtraHomeCategoryCard) => {
    if (cat.kind === 'playlist') {
      onOpenPlaylistsTab();
    } else {
      onOpenLibrary(cat.query);
    }
  };

  const heroPullScaleY = useTransform(heroPullY, [0, 140], [1, 1.07]);
  const heroPullOpacity = useTransform(heroPullY, [0, 140], [1, 0.96]);

  const beatScale = isPlaying && currentTrack?.id === featured?.id ? 1 + metrics.beatPulse * 0.032 : 1;

  return (
    <div className="flex flex-col gap-7 md:gap-10 select-none">
      {/* Unified Player Surface (compact top card on Home — shown ONLY when folded UP to 'hero') */}
      <AnimatePresence initial={false}>
        {showHeroPlayer && featured && (
          <motion.section
            key="unified-home-hero-player"
            data-testid="home-hero-card"
            initial={{ opacity: 0, y: -24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 540, damping: 34, mass: 0.6 }}
            style={{
              scale: heroScale,
              scaleY: heroPullScaleY,
              opacity: heroPullOpacity,
              y: heroPullY,
              borderRadius: heroRadius,
              transformOrigin: '50% 0%',
            }}
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={onHeroPointerDown}
            onPointerMove={onHeroPointerMove}
            onPointerUp={onHeroPointerEnd}
            onPointerCancel={onHeroPointerEnd}
            onLostPointerCapture={onHeroPointerEnd}
            className="relative z-20 overflow-hidden rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_14px_34px_-18px_rgba(0,0,0,0.2)] will-change-transform select-none touch-none cursor-grab active:cursor-grabbing"
          >
            <div className="absolute inset-0 ambient-wash pointer-events-none" />
            <div className="relative flex items-center gap-3.5 px-3.5 pt-3.5 pb-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                animate={{ scale: beatScale }}
                transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                onClick={() => onOpenPlayer('hero')}
                aria-label={`Agrandir le lecteur : ${featured.title}`}
                className="shrink-0 w-[68px] h-[68px] rounded-[18px] overflow-hidden shadow-[0_10px_24px_-10px_rgba(0,0,0,0.28)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
              >
                <ArtworkCover
                  src={featured.artworkUrl}
                  alt={featured.title}
                  fallbackHue={featured.fallbackHue}
                  roundedClass="rounded-[18px]"
                  className="w-full h-full"
                  priority
                />
              </motion.button>

              <div
                onClick={() => onOpenPlayer('hero')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenPlayer('hero');
                  }
                }}
                aria-label={`Ouvrir ${featured.title} par ${featured.artist}`}
                className="min-w-0 flex-1 py-1 cursor-pointer focus-visible:outline-none"
              >
                <h1 className="font-display text-[19px] sm:text-[22px] font-semibold tracking-[-0.024em] leading-tight text-[var(--text-primary)] truncate">
                  {featured.title}
                </h1>
                <p className="text-[13.5px] text-[var(--text-secondary)] truncate mt-0.5">
                  {featured.artist}
                </p>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                onClick={() => {
                  if (currentTrack?.id === featured.id) {
                    onTogglePlay();
                  } else {
                    onPlayTrack(featured);
                  }
                }}
                aria-label={isPlaying && currentTrack?.id === featured.id ? 'Mettre en pause' : 'Lire'}
                className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center bg-[var(--ink-control)] text-[var(--ink-control-text)] shadow-sm cursor-pointer"
              >
                {isPlaying && currentTrack?.id === featured.id ? (
                  <Pause className="h-4.5 w-4.5 fill-current" />
                ) : (
                  <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
                )}
              </motion.button>
            </div>

            {/* Subtle pull-down affordance bar to stretch card into fullscreen player */}
            <div
              className="relative flex justify-center pb-2 pt-0.5 pointer-events-none"
              aria-hidden="true"
            >
              <span className="h-1 w-9 rounded-full bg-[var(--border-strong)] opacity-65" />
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Material 3 Expressive Multi-Browse Carousel + pull-down for Playlists/Artistes/Genres */}
      <motion.section
        style={{ y: cardsPullY }}
        onPointerDown={onCardsPointerDown}
        onPointerMove={onCardsPointerMove}
        onPointerUp={onCardsPointerEnd}
        onPointerCancel={onCardsPointerEnd}
        onLostPointerCapture={onCardsPointerEnd}
        className="will-change-transform"
        data-testid="home-cards-section"
      >
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-[18px] sm:text-xl font-semibold tracking-[-0.022em] text-[var(--text-primary)] whitespace-nowrap">
            Sélections
          </h2>
          <div className="flex items-center gap-3 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={() => setCardsExpanded((v) => !v)}
              data-testid="home-cards-expand-btn"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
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
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Voir tout
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>

        {/* Mobile Expressive Snap Carousel (marked no-tab-swipe so horizontal scroll works naturally) */}
        <div
          ref={carouselRef}
          data-no-tab-swipe="true"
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
                initial={{ opacity: 0, y: 18, scale: 0.94 }}
                animate={{
                  opacity: isFocused ? 1 : 0.85,
                  scale: isFocused ? 1 : 0.945,
                  y: isFocused ? 0 : 4,
                  rotateZ: isFocused ? 0 : idx > activeSlide ? 0.6 : -0.6,
                }}
                whileTap={{ scale: 0.92 }}
                transition={{
                  type: 'spring',
                  stiffness: 500,
                  damping: 30,
                  mass: 0.6,
                  delay: Math.min(idx, 4) * 0.015,
                }}
                onClick={() => onOpenPlaylist(mix)}
                className={`snap-start shrink-0 text-left relative overflow-hidden rounded-[26px] border cursor-pointer transition-shadow duration-300 ${
                  isFocused
                    ? 'w-[72%] bg-[var(--bg-surface)] border-[var(--border-strong)] shadow-[0_18px_38px_-14px_rgba(0,0,0,0.22)]'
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
                  width: active ? 22 : 6,
                  opacity: active ? 0.9 : 0.25,
                }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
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
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={{ y: -6, scale: 1.015 }}
              whileTap={{ scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26, delay: idx * 0.04 }}
              onClick={() => onOpenPlaylist(mix)}
              className="group text-left flex flex-col gap-3 p-3.5 rounded-[26px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:shadow-[0_20px_44px_-20px_rgba(0,0,0,0.2)] transition-shadow duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <div className="relative overflow-hidden rounded-[20px] aspect-square">
                <ArtworkCover
                  src={mix.coverUrl ?? null}
                  alt={mix.name}
                  roundedClass="rounded-[20px]"
                  className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.06]"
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

        {/* Expressive extra discovery cards (Playlists, Artistes, Genres, Albums) revealed on pull-down */}
        <AnimatePresence initial={false}>
          {cardsExpanded && extraCategories.length > 0 && (
            <motion.div
              key="extra-discovery-cards"
              data-testid="home-extra-cards"
              initial={{ opacity: 0, height: 0, y: -12 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4">
                {extraCategories.map((cat, idx) => {
                  const Icon = CATEGORY_ICONS[cat.kind];
                  return (
                    <motion.button
                      key={cat.id}
                      type="button"
                      initial={{ opacity: 0, y: 18, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{
                        type: 'spring',
                        stiffness: 440,
                        damping: 26,
                        delay: idx * 0.045,
                      }}
                      onClick={() => handleCategoryClick(cat)}
                      className="flex flex-col gap-2.5 p-3.5 rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-left hover:border-[var(--border-strong)] shadow-[0_10px_28px_-18px_rgba(0,0,0,0.16)] cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="h-9 w-9 rounded-2xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-primary)]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                          {cat.count}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-[14.5px] font-semibold text-[var(--text-primary)] truncate">
                          {cat.title}
                        </p>
                        <p className="text-[11.5px] text-[var(--text-secondary)] truncate mt-0.5">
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
      </motion.section>

      {/* Expressive rounded Recents card — pull down to reveal ALL recently played tracks */}
      <motion.section
        style={{ y: recentsPullY }}
        onPointerDown={onRecentsPointerDown}
        onPointerMove={onRecentsPointerMove}
        onPointerUp={onRecentsPointerEnd}
        onPointerCancel={onRecentsPointerEnd}
        onLostPointerCapture={onRecentsPointerEnd}
        className="will-change-transform"
        data-testid="home-recents-section"
      >
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="font-display text-xl font-semibold tracking-[-0.022em] text-[var(--text-primary)]">
            Récents
          </h2>
          <div className="flex items-center gap-3">
            {allRecentTracks.length > 5 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => setRecentsExpanded((v) => !v)}
                data-testid="home-recents-expand-btn"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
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
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Bibliothèque
            </motion.button>
          </div>
        </div>

        <div
          className="rounded-[28px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 divide-y divide-[var(--border-subtle)]"
        >
          {visibleRecents.map((track, idx) => {
            const active = currentTrack?.id === track.id;
            return (
              <motion.div
                key={track.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  ease: [0.22, 1, 0.36, 1],
                  delay: Math.min(idx, 5) * 0.015,
                }}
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
      </motion.section>
    </div>
  );
});
