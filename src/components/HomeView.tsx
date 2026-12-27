import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Disc3,
  Heart,
  ListMusic,
  Mic2,
  Search,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import type { CardOriginRect } from '../utils/cardExpand';
import { buildExtraCategoryCards, type ExtraHomeCategoryCard } from '../utils/dockMotion';
import {
  formatPlaylistCount,
  getHomeCardLabel,
  selectHomeSpotlightCards,
} from '../utils/homeLayout';
import { M3_SPRING_BOUNCY, M3_SPRING_PANE_ZOOM } from '../utils/m3Motion';
import { formatDuration } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';

interface HomeViewProps {
  tracks: Track[];
  currentTrackId?: string;
  playlists: Playlist[];
  smartPlaylists: Playlist[];
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onToggleFavorite: (id: string) => void;
  onShuffleAll: () => void;
  onOpenPlaylist: (playlist: Playlist, origin?: CardOriginRect) => void;
  onOpenLibrary: (initialQuery?: string, origin?: CardOriginRect, label?: string) => void;
  onOpenPlaylistsTab: (origin?: CardOriginRect) => void;
}

const CATEGORY_ICONS: Record<ExtraHomeCategoryCard['kind'], typeof Disc3> = {
  playlist: ListMusic,
  artist: Mic2,
  genre: Sparkles,
  album: Disc3,
};

const MAX_INLINE_TRACK_RESULTS = 12;

function readCardOrigin(el: HTMLElement, radius: number): CardOriginRect {
  const r = el.getBoundingClientRect();
  return {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
    radius,
  };
}

/**
 * Ultra-light, OEM-grade Material 3 Expressive Home screen:
 * - Permanently mounted inline search <input> focused SYNCHRONOUSLY on tap so
 *   Android/iOS virtual keyboards pop up immediately without losing the user gesture!
 * - Every card opens via a sculpted full-screen Container Transform straight out of itself.
 */
export const HomeView = memo(function HomeView({
  tracks,
  currentTrackId,
  playlists,
  smartPlaylists,
  onPlayTrack,
  onToggleFavorite,
  onShuffleAll,
  onOpenPlaylist,
  onOpenLibrary,
  onOpenPlaylistsTab,
}: HomeViewProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showAllMatches, setShowAllMatches] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setShowAllMatches(false);
  }, [query]);

  // Synchronous focus right inside the user tap gesture so mobile keyboards open IMMEDIATELY
  const openSearch = useCallback(() => {
    const input = searchInputRef.current;
    if (input) {
      input.focus({ preventScroll: true });
      try {
        input.click();
      } catch {
        // Ignore synthetic click blocks
      }
    }
    setSearchOpen(true);
  }, []);

  const closeSearch = useCallback(() => {
    searchInputRef.current?.blur();
    setSearchOpen(false);
    setQuery('');
    setShowAllMatches(false);
  }, []);

  const spotlightCards = useMemo(
    () => selectHomeSpotlightCards(smartPlaylists, tracks, 4),
    [smartPlaylists, tracks]
  );

  const shortcuts = useMemo(
    () => buildExtraCategoryCards(tracks, playlists),
    [tracks, playlists]
  );

  const quickChips = useMemo(() => {
    if (!searchOpen) return [];
    const seen = new Set<string>();
    const chips: string[] = [];
    for (const t of tracks) {
      for (const candidate of [t.genre, t.artist]) {
        const clean = candidate?.trim();
        if (!clean || clean.toLowerCase() === 'local' || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        chips.push(clean);
        if (chips.length >= 6) return chips;
      }
    }
    return chips;
  }, [searchOpen, tracks]);

  const searchResults = useMemo(() => {
    if (!searchOpen) return { tracks: [] as Track[], playlists: [] as Playlist[] };
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        tracks: tracks.slice(0, MAX_INLINE_TRACK_RESULTS),
        playlists: playlists.slice(0, 4),
      };
    }
    const matchingTracks = tracks.filter((t) =>
      `${t.title} ${t.artist} ${t.album} ${t.genre}`.toLowerCase().includes(q)
    );
    const matchingPlaylists = playlists.filter((p) =>
      `${p.name} ${p.description ?? ''}`.toLowerCase().includes(q)
    );
    return { tracks: matchingTracks, playlists: matchingPlaylists };
  }, [searchOpen, query, tracks, playlists]);

  const displayedTracks = showAllMatches
    ? searchResults.tracks
    : searchResults.tracks.slice(0, MAX_INLINE_TRACK_RESULTS);
  const hiddenMatchCount = Math.max(0, searchResults.tracks.length - displayedTracks.length);

  const handleShortcutClick = (cat: ExtraHomeCategoryCard, el: HTMLElement) => {
    const origin = readCardOrigin(el, 22);
    if (cat.kind === 'playlist') {
      onOpenPlaylistsTab(origin);
    } else {
      onOpenLibrary(cat.query, origin, cat.title);
    }
  };

  return (
    <div
      data-testid="home-overview"
      className="flex flex-col gap-5 md:gap-8 select-none"
    >
      {/* Persistent top bar: real <input> stays mounted so synchronous focus opens mobile keyboard instantly */}
      <div className="relative min-h-[52px]" data-no-tab-swipe={searchOpen ? 'true' : undefined}>
        {/* Layer A: Default header */}
        <motion.div
          initial={false}
          animate={{
            opacity: searchOpen ? 0 : 1,
            scale: searchOpen ? 0.96 : 1,
            y: searchOpen ? -4 : 0,
          }}
          transition={M3_SPRING_PANE_ZOOM}
          style={{ pointerEvents: searchOpen ? 'none' : 'auto' }}
          aria-hidden={searchOpen}
          className="flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <h1 className="font-display text-[26px] md:text-[32px] font-semibold tracking-[-0.032em] text-[var(--text-primary)] leading-tight truncate">
              Pour toi
            </h1>
            <p className="text-[12.5px] md:text-[13px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {tracks.length} titre{tracks.length > 1 ? 's' : ''} · hors ligne
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={M3_SPRING_BOUNCY}
              onClick={openSearch}
              aria-label="Rechercher sur l’accueil"
              data-testid="home-search-btn"
              className="inline-flex items-center justify-center h-11 w-11 md:w-auto md:px-4 gap-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] whitespace-nowrap"
            >
              <Search className="h-[18px] w-[18px] stroke-[1.9]" aria-hidden="true" />
              <span className="hidden md:inline text-[13px] font-medium">Rechercher</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              transition={M3_SPRING_BOUNCY}
              onClick={onShuffleAll}
              disabled={tracks.length === 0}
              data-testid="home-shuffle-btn"
              className="inline-flex items-center justify-center h-11 px-4 gap-2 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-[13px] font-medium hover:opacity-92 disabled:opacity-45 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] whitespace-nowrap shrink-0"
            >
              <Shuffle className="h-[15px] w-[15px] stroke-[2.1]" aria-hidden="true" />
              <span>Aléatoire</span>
            </motion.button>
          </div>
        </motion.div>

        {/* Layer B: Always-mounted search input bar layered over header (focusable synchronously!) */}
        <motion.div
          data-testid="home-inline-search"
          data-open={searchOpen ? 'true' : 'false'}
          initial={false}
          animate={{
            opacity: searchOpen ? 1 : 0,
            scale: searchOpen ? 1 : 0.96,
          }}
          transition={M3_SPRING_PANE_ZOOM}
          style={{ pointerEvents: searchOpen ? 'auto' : 'none' }}
          className="absolute inset-x-0 top-0 flex items-center gap-2 z-10 origin-right"
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            transition={M3_SPRING_BOUNCY}
            onClick={closeSearch}
            tabIndex={searchOpen ? 0 : -1}
            aria-label="Fermer la recherche"
            data-testid="home-search-close"
            className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          >
            <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
          </motion.button>

          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              inputMode="search"
              tabIndex={searchOpen ? 0 : -1}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') closeSearch();
              }}
              placeholder="Titre, artiste, album ou playlist…"
              aria-label="Rechercher sur l’accueil"
              data-testid="home-search-input"
              className="w-full h-11 pl-10 pr-10 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--border-strong)] select-text"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus({ preventScroll: true });
                }}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </motion.div>
      </div>

      {/* Quick filter chips when search is open and query empty */}
      <AnimatePresence initial={false}>
        {searchOpen && !query.trim() && quickChips.length > 0 && (
          <motion.div
            key="home-search-chips"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={M3_SPRING_PANE_ZOOM}
            className="flex items-center gap-2 overflow-x-auto no-scrollbar -mt-2"
            data-no-tab-swipe="true"
          >
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setQuery(chip);
                  searchInputRef.current?.focus({ preventScroll: true });
                }}
                className="shrink-0 h-8 px-3.5 rounded-full text-[12px] font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
              >
                {chip}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main body smoothly cross-zooms between inline search results and the Home grid */}
      <AnimatePresence mode="wait" initial={false}>
        {searchOpen ? (
          <motion.div
            key="home-search-results"
            data-testid="home-search-results"
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.985 }}
            transition={M3_SPRING_PANE_ZOOM}
            className="flex flex-col gap-5"
          >
            {searchResults.playlists.length === 0 && searchResults.tracks.length === 0 ? (
              <div className="rounded-[26px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-8 text-center">
                <p className="text-[14px] font-medium text-[var(--text-primary)]">
                  Aucun résultat pour « {query} »
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus({ preventScroll: true });
                  }}
                  className="mt-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
                >
                  Réinitialiser la recherche
                </button>
              </div>
            ) : (
              <>
                {searchResults.playlists.length > 0 && (
                  <div className="flex flex-col gap-2.5">
                    <p className="text-[12px] font-medium text-[var(--text-muted)] px-1">
                      Playlists
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {searchResults.playlists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={(e) => onOpenPlaylist(pl, readCardOrigin(e.currentTarget, 20))}
                          className="flex items-center gap-2.5 p-2.5 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-left cursor-pointer hover:bg-[var(--bg-surface-muted)]/60 active:scale-[0.95] transition-transform min-w-0"
                        >
                          <ArtworkCover
                            src={pl.coverUrl ?? null}
                            alt={pl.name}
                            roundedClass="rounded-[12px]"
                            className="w-11 h-11 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                              {getHomeCardLabel(pl)}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate tabular-nums">
                              {formatPlaylistCount(pl.trackIds.length)}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {displayedTracks.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="text-[12px] font-medium text-[var(--text-muted)] px-1">
                      {query.trim()
                        ? `${searchResults.tracks.length} titre${searchResults.tracks.length > 1 ? 's' : ''}`
                        : 'Titres rapides'}
                    </p>
                    <div className="flex flex-col divide-y divide-[var(--border-subtle)] rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2">
                      {displayedTracks.map((track) => {
                        const isCurrent = currentTrackId === track.id;
                        return (
                          <div
                            key={track.id}
                            className={`flex items-center gap-3 py-2.5 px-1.5 rounded-2xl transition-colors ${
                              isCurrent ? 'bg-[var(--bg-surface-muted)]/75' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onPlayTrack(track, tracks)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <ArtworkCover
                                src={track.artworkUrl}
                                alt={track.title}
                                fallbackHue={track.fallbackHue}
                                roundedClass="rounded-[12px]"
                                className="w-11 h-11"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                                  {track.title}
                                </p>
                                <p className="text-[12px] text-[var(--text-secondary)] truncate">
                                  {track.artist}
                                </p>
                              </div>
                            </button>
                            <span className="text-[11.5px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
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
                              className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                            >
                              <Heart
                                className={`h-4 w-4 ${
                                  track.favorite ? 'fill-current text-[var(--text-primary)]' : ''
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    {hiddenMatchCount > 0 && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAllMatches(true)}
                          className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Afficher tout ({hiddenMatchCount} restant{hiddenMatchCount > 1 ? 's' : ''})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="home-grid-content"
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.985 }}
            transition={M3_SPRING_PANE_ZOOM}
            className="flex flex-col gap-5 md:gap-8"
          >
            {/* Uniform 2×2 (mobile) / 4-column (desktop) artwork cards */}
            {spotlightCards.length > 0 ? (
              <div
                data-testid="home-spotlight-grid"
                className="grid grid-cols-2 md:grid-cols-4 gap-3.5 md:gap-5"
              >
                {spotlightCards.map((mix, idx) => (
                  <button
                    key={mix.id}
                    type="button"
                    onClick={(e) => onOpenPlaylist(mix, readCardOrigin(e.currentTarget, 26))}
                    className="group relative aspect-[0.94/1] md:aspect-[4/4.2] w-full overflow-hidden rounded-[26px] md:rounded-[30px] bg-[var(--bg-surface-muted)] text-left cursor-pointer active:scale-[0.94] transition-transform duration-150 ease-[cubic-bezier(0.2,0.9,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] shadow-[0_8px_24px_-14px_rgba(0,0,0,0.22)]"
                  >
                    <div className="absolute inset-0 pointer-events-none transition-transform duration-300 ease-out md:group-hover:scale-[1.05]">
                      <ArtworkCover
                        src={mix.coverUrl ?? null}
                        alt={mix.name}
                        roundedClass="rounded-none"
                        className="w-full h-full"
                        priority={idx < 4}
                      />
                    </div>
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/22 to-transparent pointer-events-none"
                    />
                    <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end p-4 md:p-4.5 min-w-0">
                      <p className="font-display text-[16.5px] md:text-[18px] font-semibold tracking-[-0.022em] text-white leading-tight truncate">
                        {getHomeCardLabel(mix)}
                      </p>
                      <p className="text-[12px] text-white/84 truncate mt-0.5 tabular-nums leading-snug">
                        {formatPlaylistCount(mix.trackIds.length)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-[26px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 text-center">
                <p className="text-[14px] text-[var(--text-secondary)]">
                  Aucune sélection prête pour le moment.
                </p>
                <button
                  type="button"
                  onClick={(e) => onOpenLibrary('', readCardOrigin(e.currentTarget, 24), 'Bibliothèque')}
                  className="mt-3 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-[13px] font-medium cursor-pointer active:scale-95 transition-transform duration-150"
                >
                  Ouvrir la bibliothèque
                </button>
              </div>
            )}

            {/* 4 always-visible exploration cards (all expand full-screen like their own page!) */}
            {shortcuts.length > 0 && (
              <div
                data-testid="home-shortcuts-row"
                className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4"
              >
                {shortcuts.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.kind];
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={(e) => handleShortcutClick(cat, e.currentTarget)}
                      className="flex flex-col justify-between min-h-[104px] md:min-h-[116px] p-4 rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-left cursor-pointer hover:bg-[var(--bg-surface-muted)]/65 active:scale-[0.94] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.2,0.9,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] min-w-0 shadow-[0_6px_20px_-14px_rgba(0,0,0,0.12)]"
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] shrink-0">
                          <Icon className="h-[18px] w-[18px] stroke-[1.85]" aria-hidden="true" />
                        </span>
                        <span className="font-display text-[20px] font-semibold text-[var(--text-primary)] tabular-nums leading-none">
                          {cat.count}
                        </span>
                      </div>
                      <div className="min-w-0 mt-3">
                        <p className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-tight truncate">
                          {cat.title}
                        </p>
                        <p className="text-[11.5px] text-[var(--text-muted)] truncate mt-0.5 leading-snug">
                          {cat.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
