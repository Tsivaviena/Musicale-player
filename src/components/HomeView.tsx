import { memo, useMemo } from 'react';
import {
  Disc3,
  ListMusic,
  Mic2,
  Search,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import type { CardOriginRect } from '../utils/cardExpand';
import { buildExtraCategoryCards, type ExtraHomeCategoryCard } from '../utils/dockMotion';
import {
  formatPlaylistCount,
  getHomeCardLabel,
  selectHomeSpotlightCards,
} from '../utils/homeLayout';
import { ArtworkCover } from './ArtworkCover';

interface HomeViewProps {
  tracks: Track[];
  playlists: Playlist[];
  smartPlaylists: Playlist[];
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
 * - Zero Reprendre list, zero carousel reflows, zero backdrop blurs, minimal RAM footprint
 * - Every card opens via a sculpted full-screen Container Transform straight out of itself
 */
export const HomeView = memo(function HomeView({
  tracks,
  playlists,
  smartPlaylists,
  onShuffleAll,
  onOpenPlaylist,
  onOpenLibrary,
  onOpenPlaylistsTab,
}: HomeViewProps) {
  const spotlightCards = useMemo(
    () => selectHomeSpotlightCards(smartPlaylists, tracks, 4),
    [smartPlaylists, tracks]
  );

  const shortcuts = useMemo(
    () => buildExtraCategoryCards(tracks, playlists),
    [tracks, playlists]
  );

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
      {/* Top action bar: calm title + direct Search & Shuffle */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[26px] md:text-[32px] font-semibold tracking-[-0.032em] text-[var(--text-primary)] leading-tight truncate">
            Pour toi
          </h1>
          <p className="text-[12.5px] md:text-[13px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            {tracks.length} titre{tracks.length > 1 ? 's' : ''} · hors ligne
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => onOpenLibrary('', readCardOrigin(e.currentTarget, 999), 'Rechercher')}
            aria-label="Rechercher dans la bibliothèque"
            data-testid="home-search-btn"
            className="inline-flex items-center justify-center h-11 w-11 md:w-auto md:px-4 gap-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] active:scale-92 transition-transform duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] whitespace-nowrap"
          >
            <Search className="h-[18px] w-[18px] stroke-[1.9]" aria-hidden="true" />
            <span className="hidden md:inline text-[13px] font-medium">Rechercher</span>
          </button>

          <button
            type="button"
            onClick={onShuffleAll}
            disabled={tracks.length === 0}
            data-testid="home-shuffle-btn"
            className="inline-flex items-center justify-center h-11 px-4 gap-2 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-[13px] font-medium active:scale-92 hover:opacity-92 disabled:opacity-45 transition-[transform,opacity] duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] whitespace-nowrap shrink-0"
          >
            <Shuffle className="h-[15px] w-[15px] stroke-[2.1]" aria-hidden="true" />
            <span>Aléatoire</span>
          </button>
        </div>
      </div>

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
    </div>
  );
});
