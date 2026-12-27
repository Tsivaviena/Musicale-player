import { memo, useMemo } from 'react';
import {
  ArrowRight,
  Disc3,
  Heart,
  ListMusic,
  Mic2,
  Search,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { AudioMetrics, Playlist, Track } from '../types/music';
import type { CardOriginRect } from '../utils/cardExpand';
import { buildExtraCategoryCards, type ExtraHomeCategoryCard } from '../utils/dockMotion';
import {
  formatPlaylistCount,
  getHomeCardLabel,
  getHomeRecentTracks,
  selectHomeSpotlightCards,
} from '../utils/homeLayout';
import { formatDuration } from '../utils/smartPlaylist';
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
  onShuffleAll: () => void;
  onTogglePlay: () => void;
  onToggleFavorite: (id: string) => void;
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
 * Redesigned zero-lag Home screen ("L'accueil en un coup d'œil"):
 * - Static compositor-only layout (zero carousel reflows, zero pull-down drawers, zero backdrop blurs)
 * - 1 clear action row (Rechercher + Aléatoire)
 * - Uniform 2×2 (mobile) / 4-column (desktop) artwork grid with distinct covers
 * - Always-visible 4 quick exploration shortcuts (Playlists, Artistes, Genres, Albums)
 * - Compact 5-track "Reprendre" list using native HTML buttons for 60/120fps scrolling
 */
export const HomeView = memo(function HomeView({
  tracks,
  currentTrack,
  heroSpaceReserved = false,
  playlists,
  isPlaying,
  metrics,
  smartPlaylists,
  onPlayTrack,
  onShuffleAll,
  onTogglePlay,
  onToggleFavorite,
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

  const recentTracks = useMemo(() => getHomeRecentTracks(tracks, 5), [tracks]);

  const handleShortcutClick = (cat: ExtraHomeCategoryCard, el: HTMLElement) => {
    const origin = readCardOrigin(el, 20);
    if (cat.kind === 'playlist') {
      onOpenPlaylistsTab(origin);
    } else {
      onOpenLibrary(cat.query, origin, cat.title);
    }
  };

  return (
    <div
      data-testid="home-overview"
      className={`flex flex-col gap-6 md:gap-9 select-none transition-[padding-top] duration-200 ease-out md:pt-0 ${
        heroSpaceReserved ? 'pt-[92px]' : 'pt-0'
      }`}
    >
      {/* Top action bar: calm title + direct Search & Shuffle */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[24px] md:text-[30px] font-semibold tracking-[-0.03em] text-[var(--text-primary)] leading-tight truncate">
              Pour toi
            </h1>
            <p className="hidden md:block text-[13px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {tracks.length} titre{tracks.length > 1 ? 's' : ''} · lecture instantanée hors ligne
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenLibrary('')}
              aria-label="Rechercher dans la bibliothèque"
              data-testid="home-search-btn"
              className="inline-flex items-center justify-center h-11 w-11 md:w-auto md:px-4 gap-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] active:scale-95 transition-transform duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] whitespace-nowrap"
            >
              <Search className="h-[18px] w-[18px] stroke-[1.9]" aria-hidden="true" />
              <span className="hidden md:inline text-[13px] font-medium">Rechercher</span>
            </button>

            <button
              type="button"
              onClick={onShuffleAll}
              disabled={tracks.length === 0}
              data-testid="home-shuffle-btn"
              className="inline-flex items-center justify-center h-11 px-4 gap-2 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-[13px] font-medium active:scale-95 hover:opacity-92 disabled:opacity-45 transition-[transform,opacity] duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] whitespace-nowrap shrink-0"
            >
              <Shuffle className="h-[15px] w-[15px] stroke-[2.1]" aria-hidden="true" />
              <span>Aléatoire</span>
            </button>
          </div>
        </div>

        {/* Uniform 2×2 (mobile) / 4-column (desktop) artwork grid */}
        {spotlightCards.length > 0 ? (
          <div
            data-testid="home-spotlight-grid"
            className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4"
          >
            {spotlightCards.map((mix, idx) => (
              <button
                key={mix.id}
                type="button"
                onClick={(e) => onOpenPlaylist(mix, readCardOrigin(e.currentTarget, 24))}
                className="group relative aspect-square md:aspect-[4/3] w-full overflow-hidden rounded-[24px] md:rounded-[28px] bg-[var(--bg-surface-muted)] text-left cursor-pointer active:scale-[0.96] transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
              >
                <div className="absolute inset-0 pointer-events-none transition-transform duration-300 ease-out md:group-hover:scale-[1.04]">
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
                  className="absolute inset-0 bg-gradient-to-t from-black/78 via-black/22 to-transparent pointer-events-none"
                />
                <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end p-3.5 md:p-4 min-w-0">
                  <p className="font-display text-[15.5px] md:text-[16.5px] font-semibold tracking-[-0.02em] text-white leading-tight truncate">
                    {getHomeCardLabel(mix)}
                  </p>
                  <p className="text-[11.5px] text-white/84 truncate mt-0.5 tabular-nums leading-snug">
                    {formatPlaylistCount(mix.trackIds.length)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 text-center">
            <p className="text-[14px] text-[var(--text-secondary)]">
              Aucune sélection prête pour le moment.
            </p>
            <button
              type="button"
              onClick={() => onOpenLibrary('')}
              className="mt-3 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[var(--ink-control)] text-[var(--ink-control-text)] text-[13px] font-medium cursor-pointer active:scale-95 transition-transform duration-150"
            >
              Ouvrir la bibliothèque
            </button>
          </div>
        )}

        {/* 4 always-visible exploration shortcuts (zero hidden gesture required) */}
        {shortcuts.length > 0 && (
          <div
            data-testid="home-shortcuts-row"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 md:gap-3"
          >
            {shortcuts.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.kind];
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={(e) => handleShortcutClick(cat, e.currentTarget)}
                  className="flex items-center gap-3 min-h-[56px] px-3.5 py-2.5 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-left cursor-pointer hover:bg-[var(--bg-surface-muted)]/65 active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] min-w-0"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] shrink-0">
                    <Icon className="h-[17px] w-[17px] stroke-[1.8]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                      {cat.title}
                    </p>
                    <p className="text-[11.5px] text-[var(--text-muted)] tabular-nums truncate mt-0.5 leading-snug">
                      {cat.count}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Compact "Reprendre" list (5 tracks max, native buttons, zero Framer Motion list overhead) */}
      <section data-testid="home-recents-section">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-[19px] md:text-[20px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Reprendre
          </h2>
          <button
            type="button"
            onClick={() => onOpenLibrary('')}
            className="inline-flex items-center gap-1 min-h-[40px] px-1 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Tout voir</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {recentTracks.length > 0 ? (
          <div className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1.5 divide-y divide-[var(--border-subtle)]">
            {recentTracks.map((track) => {
              const active = currentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  className={`flex items-center gap-2 py-1.5 px-2 rounded-[18px] transition-colors duration-150 ${
                    active ? 'bg-[var(--bg-surface-muted)]/75' : 'hover:bg-[var(--bg-surface-muted)]/45'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => (active ? onTogglePlay() : onPlayTrack(track))}
                    className="flex items-center gap-3.5 min-w-0 flex-1 min-h-[56px] text-left cursor-pointer active:scale-[0.985] transition-transform duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] rounded-[14px]"
                  >
                    <ArtworkCover
                      src={track.artworkUrl}
                      alt={track.title}
                      fallbackHue={track.fallbackHue}
                      roundedClass="rounded-[12px]"
                      className="w-12 h-12"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[14px] truncate leading-snug ${
                          active
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'font-medium text-[var(--text-primary)]'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-[12.5px] text-[var(--text-secondary)] truncate mt-0.5 leading-snug">
                        {track.artist}
                        {track.album && !/^(music|bibliothèque locale|import local)$/i.test(track.album.trim())
                          ? ` · ${track.album}`
                          : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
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
                      className="h-11 w-11 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] active:scale-90 transition-transform duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          track.favorite ? 'fill-current text-[var(--text-primary)]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 text-center text-[13.5px] text-[var(--text-secondary)]">
            Aucun titre écouté récemment.
          </div>
        )}
      </section>
    </div>
  );
});
