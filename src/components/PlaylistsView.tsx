import { memo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Play, Plus, Trash2 } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import type { CardOriginRect } from '../utils/cardExpand';
import { formatDuration } from '../utils/smartPlaylist';
import { ArtworkCover } from './ArtworkCover';

interface PlaylistsViewProps {
  tracks: Track[];
  smartPlaylists: Playlist[];
  customPlaylists: Playlist[];
  selectedPlaylist: Playlist | null;
  onSelectPlaylist: (playlist: Playlist | null, origin?: CardOriginRect) => void;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onOpenCreateModal: () => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  hideBackButton?: boolean;
}

export const PlaylistsView = memo(function PlaylistsView({
  tracks,
  smartPlaylists,
  customPlaylists,
  selectedPlaylist,
  onSelectPlaylist,
  onPlayTrack,
  onOpenCreateModal,
  onDeletePlaylist,
  onRemoveTrackFromPlaylist,
  hideBackButton = false,
}: PlaylistsViewProps) {
  const [filter, setFilter] = useState<'all' | 'smart' | 'custom'>('all');

  if (selectedPlaylist) {
    const playlistTracks = selectedPlaylist.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    const cover =
      selectedPlaylist.coverUrl ?? playlistTracks[0]?.artworkUrl ?? null;
    const totalDur = playlistTracks.reduce((sum, t) => sum + t.duration, 0);

    return (
      <div className="flex flex-col gap-6">
        {!hideBackButton && (
          <button
            type="button"
            onClick={() => onSelectPlaylist(null)}
            className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors self-start cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour aux playlists
          </button>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end gap-6 pb-6 border-b border-[var(--border-subtle)]">
          <ArtworkCover
            src={cover}
            alt={selectedPlaylist.name}
            roundedClass="rounded-2xl"
            className="w-40 h-40 sm:w-44 sm:h-44 shadow-[0_14px_34px_rgba(0,0,0,0.1)]"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {selectedPlaylist.isSmart ? 'Playlist automatique' : 'Playlist personnelle'}
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] mt-1">
              {selectedPlaylist.name}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1.5">
              {selectedPlaylist.description} · {playlistTracks.length} titres ·{' '}
              {formatDuration(totalDur)}
            </p>
            <div className="flex items-center gap-3 mt-5">
              {playlistTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayTrack(playlistTracks[0], playlistTracks)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Tout écouter
                </button>
              )}
              {!selectedPlaylist.isSmart && (
                <button
                  type="button"
                  onClick={() => {
                    onDeletePlaylist(selectedPlaylist.id);
                    onSelectPlaylist(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Supprimer
                </button>
              )}
            </div>
          </div>
        </div>

        {playlistTracks.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] py-10 text-center">
            Cette playlist ne contient aucune piste pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {playlistTracks.map((track) => (
              <div
                key={track.id}
                className="flex items-center gap-3.5 py-3 px-2 -mx-2 rounded-xl hover:bg-[var(--bg-surface)]/80 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack(track, playlistTracks)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <ArtworkCover
                    src={track.artworkUrl}
                    alt={track.title}
                    fallbackHue={track.fallbackHue}
                    roundedClass="rounded-xl"
                    className="w-11 h-11"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium truncate">{track.title}</p>
                    <p className="text-[12.5px] text-[var(--text-secondary)] truncate">
                      {track.artist} · {track.album}
                    </p>
                  </div>
                </button>
                <span className="text-[12px] font-mono tabular-nums text-[var(--text-muted)]">
                  {formatDuration(track.duration)}
                </span>
                {!selectedPlaylist.isSmart && (
                  <button
                    type="button"
                    onClick={() =>
                      onRemoveTrackFromPlaylist(selectedPlaylist.id, track.id)
                    }
                    aria-label={`Retirer ${track.title}`}
                    className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const showSmart = filter === 'all' || filter === 'smart';
  const showCustom = filter === 'all' || filter === 'custom';

  const getCover = (pl: Playlist) =>
    pl.coverUrl ?? tracks.find((t) => t.id === pl.trackIds[0])?.artworkUrl ?? null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            Playlists
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Organisation manuelle et sélections automatiques embarquées
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 transition-opacity cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Nouvelle playlist
        </button>
      </div>

      {/* Filter segmented bar */}
      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface-muted)] self-start">
        {(
          [
            { id: 'all', label: 'Toutes' },
            { id: 'smart', label: 'Automatiques' },
            { id: 'custom', label: 'Personnelles' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`relative px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              filter === tab.id
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {filter === tab.id && (
              <motion.span
                layoutId="playlist-filter-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
          </button>
        ))}
      </div>

      {showCustom && (
        <section>
          <h2 className="font-display text-lg font-semibold mb-4 text-[var(--text-primary)]">
            Personnelles
          </h2>
          {customPlaylists.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-6">
              Créez votre première playlist manuelle ou intelligente.
            </p>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-5">
              {customPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    onSelectPlaylist(pl, {
                      top: r.top,
                      left: r.left,
                      width: r.width,
                      height: r.height,
                      radius: 20,
                    });
                  }}
                  className="text-left flex flex-col gap-2.5 p-3 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]/60 active:scale-[0.95] transition-[transform,background-color] duration-150 cursor-pointer"
                >
                  <ArtworkCover
                    src={getCover(pl)}
                    alt={pl.name}
                    roundedClass="rounded-[14px]"
                    className="w-full aspect-square"
                  />
                  <div className="min-w-0 px-0.5 pb-0.5">
                    <p className="text-[14px] font-semibold truncate">{pl.name}</p>
                    <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5 tabular-nums">
                      {pl.trackIds.length} titre{pl.trackIds.length > 1 ? 's' : ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {showSmart && (
        <section>
          <h2 className="font-display text-lg font-semibold mb-4 text-[var(--text-primary)]">
            Intelligentes
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
            {smartPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  onSelectPlaylist(pl, {
                    top: r.top,
                    left: r.left,
                    width: r.width,
                    height: r.height,
                    radius: 20,
                  });
                }}
                className="text-left flex items-center gap-3.5 p-3 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]/60 active:scale-[0.96] transition-[transform,background-color] duration-150 cursor-pointer"
              >
                <ArtworkCover
                  src={getCover(pl)}
                  alt={pl.name}
                  roundedClass="rounded-[14px]"
                  className="w-16 h-16 sm:w-18 sm:h-18"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[var(--text-primary)] truncate">
                    {pl.name}
                  </p>
                  <p className="text-[12px] text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                    {pl.description}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-muted)] mt-1 tabular-nums">
                    {pl.trackIds.length} titre{pl.trackIds.length > 1 ? 's' : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
});
