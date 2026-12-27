import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownUp, FolderOpen, Heart, ListPlus, RefreshCw, Search, X } from 'lucide-react';
import type { AudioMetrics, Playlist, SortField, Track } from '../types/music';
import type { ScanStatus } from '../utils/localMediaScanner';
import { formatDuration, sortTracks } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface LibraryViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  metrics: AudioMetrics;
  customPlaylists: Playlist[];
  scanStatus: ScanStatus;
  isNativeAndroid: boolean;
  initialQuery?: string;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onTogglePlay: () => void;
  onToggleFavorite: (id: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onImportAudio: () => void;
  onRescanDevice: (requestPermission: boolean) => void;
}

const VISIBLE_BATCH = 24;

const SORT_LABELS: Array<{ id: SortField; label: string }> = [
  { id: 'recent', label: 'Récents' },
  { id: 'title', label: 'Titre' },
  { id: 'artist', label: 'Artiste' },
  { id: 'plays', label: 'Écoutes' },
  { id: 'duration', label: 'Durée' },
];

export const LibraryView = memo(function LibraryView({
  tracks,
  currentTrack,
  isPlaying,
  metrics,
  customPlaylists,
  scanStatus,
  isNativeAndroid,
  initialQuery,
  onPlayTrack,
  onTogglePlay,
  onToggleFavorite,
  onAddTrackToPlaylist,
  onImportAudio,
  onRescanDevice,
}: LibraryViewProps) {
  const [query, setQuery] = useState(initialQuery ?? '');
  const [sortField, setSortField] = useState<SortField>('recent');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(VISIBLE_BATCH);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof initialQuery === 'string') {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    setVisibleCount(VISIBLE_BATCH);
  }, [query, sortField, sortDir]);

  const menuTrack = useMemo(
    () => (menuTrackId ? tracks.find((t) => t.id === menuTrackId) ?? null : null),
    [menuTrackId, tracks]
  );

  const visibleTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? tracks.filter((t) =>
          `${t.title} ${t.artist} ${t.album} ${t.genre}`.toLowerCase().includes(q)
        )
      : tracks;
    return sortTracks(filtered, sortField, sortDir);
  }, [tracks, query, sortField, sortDir]);

  const renderedTracks = useMemo(
    () => visibleTracks.slice(0, visibleCount),
    [visibleTracks, visibleCount]
  );
  const remainingCount = Math.max(0, visibleTracks.length - renderedTracks.length);

  useEffect(() => {
    if (remainingCount === 0) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => prev + VISIBLE_BATCH);
        }
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [remainingCount, renderedTracks.length]);

  const handleSortClick = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'title' || field === 'artist' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            Bibliothèque
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {scanStatus === 'scanning'
              ? 'Détection automatique de votre musique…'
              : isNativeAndroid
              ? `${tracks.length} pistes détectées sur l’appareil`
              : `${tracks.length} pistes prêtes à l’écoute`}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isNativeAndroid && (
            <button
              type="button"
              disabled={scanStatus === 'scanning'}
              onClick={() => onRescanDevice(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${scanStatus === 'scanning' ? 'animate-spin' : ''}`}
              />
              Actualiser
            </button>
          )}
          <button
            type="button"
            onClick={onImportAudio}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Ajouter un fichier
          </button>
        </div>
      </div>

      {/* Native Android automatic scan permission banner */}
      {isNativeAndroid && scanStatus === 'permission-required' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <div>
            <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
              Détection automatique des fichiers audio
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Autorisez l’accès à votre musique pour charger automatiquement toutes vos pistes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRescanDevice(true)}
            className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            Autoriser
          </button>
        </div>
      )}

      {/* Search + sort toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un titre, artiste ou album"
            aria-label="Rechercher dans la bibliothèque"
            className="w-full pl-10 pr-9 py-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto touch-pan-x pb-1 lg:pb-0">
          <ArrowDownUp className="h-3.5 w-3.5 text-[var(--text-muted)] mr-1 shrink-0" aria-hidden="true" />
          {SORT_LABELS.map((item) => {
            const active = sortField === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSortClick(item.id)}
                className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="library-sort-active"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Track table list */}
      {visibleTracks.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-dashed border-[var(--border-strong)]">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Aucune piste ne correspond à « {query} »
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
          >
            Réinitialiser la recherche
          </button>
        </div>
      ) : (
        <>
          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {renderedTracks.map((track) => {
            const isCurrent = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                style={{ contain: 'layout style' }}
                className={`relative flex items-center gap-3.5 py-3 px-2 -mx-2 rounded-xl transition-colors ${
                  isCurrent ? 'bg-[var(--bg-surface)]' : 'hover:bg-[var(--bg-surface)]/75'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    isCurrent ? onTogglePlay() : onPlayTrack(track, visibleTracks)
                  }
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
                    <p className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                      {track.title}
                    </p>
                    <p className="text-[12.5px] text-[var(--text-secondary)] truncate mt-0.5">
                      {track.artist} · {track.album}
                    </p>
                  </div>
                </button>

                <div className="hidden md:flex items-center gap-6 text-[12px] text-[var(--text-muted)] shrink-0">
                  <span className="w-28 truncate">{track.genre}</span>
                  <span className="font-mono tabular-nums w-14 text-right">
                    {track.bpm} BPM
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isCurrent && (
                    <WaveformBars
                      bars={metrics.bars}
                      count={4}
                      isPlaying={isPlaying}
                      className="h-3.5 gap-[2px] text-[var(--text-primary)] mr-1"
                    />
                  )}
                  <span className="hidden sm:inline text-[12px] font-mono tabular-nums text-[var(--text-muted)] w-10 text-right mr-1">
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
                    className="h-10 w-10 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        track.favorite ? 'fill-current text-[var(--text-primary)]' : ''
                      }`}
                    />
                  </button>

                  {customPlaylists.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMenuTrackId(track.id)}
                      aria-label={`Ajouter ${track.title} à une playlist`}
                      className="h-10 w-10 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          </div>
          {remainingCount > 0 && (
            <div ref={loadMoreRef} className="flex justify-center pt-1 pb-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + VISIBLE_BATCH)}
                className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
              >
                Afficher plus ({remainingCount} restante{remainingCount > 1 ? 's' : ''})
              </button>
            </div>
          )}
        </>
      )}

      {/* Top-level playlist picker sheet so it never clips behind the floating dock */}
      <AnimatePresence>
        {menuTrack && (
          <motion.div
            key="library-playlist-picker"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Ajouter ${menuTrack.title} à une playlist`}
          >
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setMenuTrackId(null)}
              className="absolute inset-0 bg-black/35 dark:bg-black/55 cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="relative z-10 w-full sm:max-w-sm p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-5 rounded-t-[28px] sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[0_20px_56px_rgba(0,0,0,0.22)]"
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Ajouter à une playlist
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    {menuTrack.title} · {menuTrack.artist}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuTrackId(null)}
                  aria-label="Fermer"
                  className="h-8 w-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-col gap-1 max-h-64 overflow-y-auto soft-scroll">
                {customPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      onAddTrackToPlaylist(pl.id, menuTrack.id);
                      setMenuTrackId(null);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors truncate cursor-pointer"
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
