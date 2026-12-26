import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';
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
import {
  computePixelCarouselLayout,
  M3_SPRING_BOUNCY,
  M3_SPRING_SPATIAL,
  resolvePixelCarouselTarget,
} from '../utils/m3Motion';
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

const PIXEL_CARD_HEIGHT = 168;
const PIXEL_CARD_GAP = 10;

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

  const cardsSectionRef = useRef<HTMLElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const labelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const artMaskRefs = useRef<Array<HTMLDivElement | null>>([]);
  const focalIndexRef = useRef<number>(0);

  const carouselProgress = useMotionValue(0);
  const pullY = useMotionValue(0);
  const cardsExpandedRef = useRef(cardsExpanded);
  const pullDraggedAtRef = useRef(0);
  const carouselDraggedAtRef = useRef(0);
  const recentsStartYRef = useRef<number | null>(null);

  useEffect(() => {
    cardsExpandedRef.current = cardsExpanded;
  }, [cardsExpanded]);

  // Direct-DOM Pixel Multi-Browse mask positioning (zero React setState, exact width conservation!)
  const applyPixelCarousel = useCallback(
    (rawP: number) => {
      const container = carouselRef.current;
      if (!container) return;
      const cw = container.clientWidth;
      if (cw <= 0) return;

      const count = quickMixes.length;
      const slots = computePixelCarouselLayout(count, cw, rawP, PIXEL_CARD_GAP);
      const artFixedW = Math.max(200, Math.round(cw * 0.56));
      container.dataset.carouselProgress = rawP.toFixed(3);

      slots.forEach((slot, idx) => {
        const el = cardRefs.current[idx];
        if (!el) return;

        if (slot.width <= 0.5) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          el.style.width = '0px';
          el.style.transform = `translate3d(${slot.left}px, 0, 0)`;
          return;
        }

        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.width = `${slot.width}px`;
        el.style.borderRadius = `${slot.borderRadius}px`;
        el.style.transform = `translate3d(${slot.left}px, 0, 0)`;

        if (slot.isFocal) focalIndexRef.current = idx;

        const art = artMaskRefs.current[idx];
        if (art) {
          art.style.width = `${artFixedW}px`;
          art.style.marginLeft = `${-artFixedW / 2}px`;
        }

        const label = labelRefs.current[idx];
        if (label) {
          label.style.opacity = String(slot.labelOpacity);
          label.style.transform = `translate3d(0, ${(1 - slot.labelOpacity) * 6}px, 0)`;
        }
      });
    },
    [quickMixes.length]
  );

  // Subscribe to MotionValue updates directly (60fps GPU-safe spring playback)
  useEffect(() => {
    applyPixelCarousel(carouselProgress.get());
    const unsub = carouselProgress.on('change', (latest) => {
      applyPixelCarousel(latest);
    });
    const onResize = () => applyPixelCarousel(carouselProgress.get());
    window.addEventListener('resize', onResize);
    return () => {
      unsub();
      window.removeEventListener('resize', onResize);
    };
  }, [applyPixelCarousel, carouselProgress]);

  // Unified gesture controller on the entire cards zone:
  // - Horizontal drag inside carousel scrubs the Pixel Multi-Browse cards 1:1
  // - Vertical pull-down anywhere inside the section reveals the matching 168px discovery cards
  useEffect(() => {
    const section = cardsSectionRef.current;
    const carousel = carouselRef.current;
    if (!section) return;

    const maxP = Math.max(0, quickMixes.length - 1);
    let active = false;
    let startX = 0;
    let startY = 0;
    let startP = 0;
    let inCarousel = false;
    let locked: 'undecided' | 'vertical' | 'horizontal' = 'undecided';
    let samples: Array<{ p: number; t: number }> = [];

    const computeVelP = () => {
      if (samples.length < 2) return 0;
      const last = samples[samples.length - 1];
      let anchor = samples[0];
      for (let i = samples.length - 2; i >= 0; i--) {
        anchor = samples[i];
        if (last.t - anchor.t >= 90) break;
      }
      const dt = (last.t - anchor.t) / 1000;
      return dt > 0.005 ? (last.p - anchor.p) / dt : 0;
    };

    const start = (x: number, y: number, target: EventTarget | null) => {
      active = true;
      startX = x;
      startY = y;
      locked = 'undecided';
      inCarousel = Boolean(carousel && target instanceof Node && carousel.contains(target));
      if (inCarousel) {
        carouselProgress.stop();
        startP = carouselProgress.get();
        samples = [{ p: startP, t: performance.now() }];
      }
      pullY.stop();
    };

    const move = (x: number, y: number, cancelEvent?: () => void) => {
      if (!active) return;
      const dx = x - startX;
      const dy = y - startY;
      const now = performance.now();

      if (locked === 'undecided') {
        if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
        if (inCarousel && Math.abs(dx) > Math.abs(dy) * 1.05) {
          locked = 'horizontal';
          carouselProgress.stop();
          startX = x;
          startP = carouselProgress.get();
          samples = [{ p: startP, t: now }];
        } else if (
          extraCategories.length > 0 &&
          ((!cardsExpandedRef.current && dy > 0) || (cardsExpandedRef.current && dy < 0))
        ) {
          locked = 'vertical';
        } else {
          active = false;
          return;
        }
      }

      if (locked === 'horizontal') {
        cancelEvent?.();
        const cw = carousel?.clientWidth || 358;
        const rawNext = startP - (x - startX) / (cw * 0.44);
        let clamped = rawNext;
        if (rawNext < 0) clamped = rawNext * 0.14;
        else if (rawNext > maxP) clamped = maxP + (rawNext - maxP) * 0.14;
        carouselProgress.set(Math.max(0, Math.min(maxP, clamped)));
        samples.push({ p: rawNext, t: now });
        if (samples.length > 10) samples.shift();
        return;
      }

      if (locked === 'vertical') {
        cancelEvent?.();
        const elastic = Math.sign(dy) * Math.min(24, Math.abs(dy) * 0.34);
        pullY.set(elastic);

        if (!cardsExpandedRef.current && dy > 22) {
          cardsExpandedRef.current = true;
          pullDraggedAtRef.current = now;
          setCardsExpanded(true);
          active = false;
          animate(pullY, 0, M3_SPRING_SPATIAL);
        } else if (cardsExpandedRef.current && dy < -26) {
          cardsExpandedRef.current = false;
          pullDraggedAtRef.current = now;
          setCardsExpanded(false);
          active = false;
          animate(pullY, 0, M3_SPRING_SPATIAL);
        }
      }
    };

    const end = () => {
      if (!active) return;
      const wasHorizontal = locked === 'horizontal';
      active = false;
      locked = 'undecided';

      if (wasHorizontal) {
        carouselDraggedAtRef.current = performance.now();
        const velP = computeVelP();
        const target = resolvePixelCarouselTarget(carouselProgress.get(), velP, quickMixes.length);
        animate(carouselProgress, target, {
          type: 'spring',
          stiffness: 280,
          damping: 29,
          mass: 0.85,
          velocity: velP,
        });
      }
      if (Math.abs(pullY.get()) > 0.5) {
        animate(pullY, 0, M3_SPRING_SPATIAL);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      start(e.touches[0].clientX, e.touches[0].clientY, e.target);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      move(e.touches[0].clientX, e.touches[0].clientY, () => e.preventDefault());
    };
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      start(e.clientX, e.clientY, e.target);
      const onWinMove = (ev: MouseEvent) => move(ev.clientX, ev.clientY);
      const onWinUp = () => {
        window.removeEventListener('mousemove', onWinMove);
        window.removeEventListener('mouseup', onWinUp);
        end();
      };
      window.addEventListener('mousemove', onWinMove);
      window.addEventListener('mouseup', onWinUp);
    };

    section.addEventListener('touchstart', onTouchStart, { passive: true });
    section.addEventListener('touchmove', onTouchMove, { passive: false });
    section.addEventListener('touchend', end, { passive: true });
    section.addEventListener('touchcancel', end, { passive: true });
    section.addEventListener('mousedown', onMouseDown);
    return () => {
      section.removeEventListener('touchstart', onTouchStart);
      section.removeEventListener('touchmove', onTouchMove);
      section.removeEventListener('touchend', end);
      section.removeEventListener('touchcancel', end);
      section.removeEventListener('mousedown', onMouseDown);
    };
  }, [carouselProgress, extraCategories.length, pullY, quickMixes.length]);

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

  const handleMixClick = (mix: Playlist, idx: number) => {
    const now = performance.now();
    if (now - pullDraggedAtRef.current < 240 || now - carouselDraggedAtRef.current < 220) return;
    // Pixel Wallpaper feel: tapping a peeking Medium/Small card glides it smoothly into focus first
    if (idx !== focalIndexRef.current && window.matchMedia('(max-width: 767px)').matches) {
      animate(carouselProgress, idx, {
        type: 'spring',
        stiffness: 280,
        damping: 29,
        mass: 0.85,
      });
      return;
    }
    onOpenPlaylist(mix);
  };

  const handleCategoryClick = (cat: ExtraHomeCategoryCard) => {
    if (performance.now() - pullDraggedAtRef.current < 240) return;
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
      {/* Unified Material 3 Multi-Browse Pixel Stage (same background, zero separation, uniform 168px card height) */}
      <motion.section
        ref={cardsSectionRef}
        data-testid="home-cards-section"
        style={{ y: pullY }}
        className="will-change-transform"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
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
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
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

        {/* Mobile Pixel Wallpaper Multi-Browse Carousel (all cards identical 168px height, smooth pill morphing) */}
        <div
          ref={carouselRef}
          data-no-tab-swipe="true"
          data-testid="m3-home-carousel"
          style={{ height: PIXEL_CARD_HEIGHT }}
          className="relative md:hidden w-full overflow-hidden touch-none"
        >
          {quickMixes.map((mix, idx) => (
            <button
              key={mix.id}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => handleMixClick(mix, idx)}
              style={{
                height: PIXEL_CARD_HEIGHT,
                width: idx === 0 ? 190 : idx === 1 ? 104 : 44,
                borderRadius: idx === 2 ? 22 : 30,
                opacity: idx < 3 ? 1 : 0,
              }}
              className="absolute top-0 left-0 overflow-hidden text-left cursor-pointer will-change-[transform,width,border-radius,opacity] active:brightness-95 transition-[filter] duration-150"
            >
              {/* Fixed-width centered cover mask so artwork NEVER stretches as the pill narrows */}
              <div
                ref={(el) => {
                  artMaskRefs.current[idx] = el;
                }}
                style={{ width: 204, marginLeft: -102, height: PIXEL_CARD_HEIGHT }}
                className="absolute top-0 left-1/2 pointer-events-none"
              >
                <ArtworkCover
                  src={mix.coverUrl ?? null}
                  alt={mix.name}
                  roundedClass="rounded-none"
                  className="w-full h-full"
                  priority={idx < 3}
                />
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/78 via-black/22 to-transparent pointer-events-none"
              />
              <div
                ref={(el) => {
                  labelRefs.current[idx] = el;
                }}
                style={{ opacity: idx === 0 ? 1 : 0 }}
                className="relative z-10 h-full flex flex-col justify-end p-4 min-w-0 will-change-[opacity,transform]"
              >
                <p className="font-display text-[17.5px] font-semibold tracking-[-0.025em] text-white leading-tight truncate drop-shadow-xs">
                  {mix.name}
                </p>
                <p className="text-[11.5px] text-white/85 truncate mt-0.5 leading-snug">
                  {mix.trackIds.length} titre{mix.trackIds.length > 1 ? 's' : ''}
                </p>
              </div>
            </button>
          ))}
        </div>

        {/* Desktop full-bleed editorial grid (uniform dimensions) */}
        <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {quickMixes.slice(0, 4).map((mix, idx) => (
            <motion.button
              key={mix.id}
              type="button"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={{ y: -4, scale: 1.015 }}
              whileTap={{ scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, delay: idx * 0.04 }}
              onClick={() => onOpenPlaylist(mix)}
              className="group relative text-left overflow-hidden rounded-[30px] aspect-[4/3] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <div className="absolute inset-0 pointer-events-none">
                <ArtworkCover
                  src={mix.coverUrl ?? null}
                  alt={mix.name}
                  roundedClass="rounded-[30px]"
                  className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                />
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/78 via-black/22 to-transparent pointer-events-none"
              />
              <div className="relative z-10 h-full flex flex-col justify-end p-4 min-w-0">
                <p className="font-display text-[17px] font-semibold text-white truncate">
                  {mix.name}
                </p>
                <p className="text-[12px] text-white/82 truncate mt-0.5">
                  {mix.trackIds.length} titre{mix.trackIds.length > 1 ? 's' : ''} · {mix.description}
                </p>
              </div>
            </motion.button>
          ))}
        </div>

        {/* Extra discovery cards: EXACT SAME 168px height, 30px corners, 10px gutter & same background */}
        <AnimatePresence initial={false}>
          {cardsExpanded && extraCategories.length > 0 && (
            <motion.div
              key="extra-discovery-cards"
              data-testid="home-extra-cards"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30, mass: 0.8 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-4 pt-2.5 md:pt-4">
                {extraCategories.map((cat, idx) => {
                  const Icon = CATEGORY_ICONS[cat.kind];
                  return (
                    <motion.button
                      key={cat.id}
                      type="button"
                      initial={{ opacity: 0, y: 14, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.94 }}
                      whileTap={{ scale: 0.95 }}
                      transition={{
                        ...M3_SPRING_BOUNCY,
                        delay: idx * 0.035,
                      }}
                      onClick={() => handleCategoryClick(cat)}
                      className="group relative overflow-hidden rounded-[30px] h-[168px] md:h-auto md:aspect-[4/3] text-left cursor-pointer"
                    >
                      <div className="absolute inset-0 pointer-events-none">
                        <ArtworkCover
                          src={cat.coverUrl}
                          alt={cat.title}
                          fallbackHue={cat.fallbackHue}
                          roundedClass="rounded-[30px]"
                          className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-black/78 via-black/22 to-transparent pointer-events-none"
                      />
                      <div className="relative z-10 h-full flex flex-col justify-between p-4 min-w-0">
                        <div className="flex items-center justify-between text-white/90">
                          <Icon className="h-4.5 w-4.5 stroke-[1.9]" aria-hidden="true" />
                          <span className="font-display text-[19px] font-semibold tabular-nums leading-none drop-shadow-xs">
                            {cat.count}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-display text-[16.5px] font-semibold tracking-[-0.02em] text-white leading-tight truncate drop-shadow-xs">
                            {cat.title}
                          </p>
                          <p className="text-[11.5px] text-white/82 truncate mt-0.5 leading-snug">
                            {cat.subtitle}
                          </p>
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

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
