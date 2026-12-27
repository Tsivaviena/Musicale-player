import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import type { AudioMetrics, Playlist, Track } from '../types/music';
import type { ScanStatus } from '../utils/localMediaScanner';
import {
  computeContainerClipInset,
  FULLSCREEN_CLIP_INSET,
  type CardOriginRect,
} from '../utils/cardExpand';
import { ArtworkCover } from './ArtworkCover';
import { LibraryView } from './LibraryView';
import { PlaylistsView } from './PlaylistsView';

export interface ExpandedHomeCard {
  id: string;
  kind: 'playlist' | 'playlists' | 'library';
  title: string;
  subtitle?: string;
  coverUrl?: string | null;
  fallbackHue?: number;
  playlist?: Playlist;
  query?: string;
  origin: CardOriginRect;
}

interface ExpandingCardSheetProps {
  card: ExpandedHomeCard | null;
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  metrics: AudioMetrics;
  smartPlaylists: Playlist[];
  customPlaylists: Playlist[];
  scanStatus: ScanStatus;
  isNativeAndroid: boolean;
  heroSpaceReserved?: boolean;
  onClose: () => void;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onTogglePlay: () => void;
  onToggleFavorite: (id: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onOpenCreateModal: () => void;
  onImportAudio: () => void;
  onRescanDevice: (requestPermission: boolean) => void;
}

/**
 * Material 3 Container Transform full-screen page emerging directly out of the tapped Home card.
 * Uses GPU-composited clip-path inset animation so text and artwork never distort mid-flight.
 */
export function ExpandingCardSheet({
  card,
  tracks,
  currentTrack,
  isPlaying,
  metrics,
  smartPlaylists,
  customPlaylists,
  scanStatus,
  isNativeAndroid,
  heroSpaceReserved = false,
  onClose,
  onPlayTrack,
  onTogglePlay,
  onToggleFavorite,
  onAddTrackToPlaylist,
  onRemoveTrackFromPlaylist,
  onDeletePlaylist,
  onOpenCreateModal,
  onImportAudio,
  onRescanDevice,
}: ExpandingCardSheetProps) {
  const [innerPlaylistId, setInnerPlaylistId] = useState<string | null>(null);
  const [vp, setVp] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  useEffect(() => {
    const sync = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  useEffect(() => {
    if (!card) {
      setInnerPlaylistId(null);
      return;
    }
    if (card.kind === 'playlist' && card.playlist) {
      setInnerPlaylistId(card.playlist.id);
    } else {
      setInnerPlaylistId(null);
    }
  }, [card]);

  const allPlaylists = useMemo(
    () => [...smartPlaylists, ...customPlaylists],
    [smartPlaylists, customPlaylists]
  );

  const activePlaylist = useMemo(
    () => allPlaylists.find((p) => p.id === innerPlaylistId) ?? card?.playlist ?? null,
    [allPlaylists, innerPlaylistId, card?.playlist]
  );

  const handleBack = () => {
    if (card?.kind === 'playlists' && innerPlaylistId) {
      setInnerPlaylistId(null);
      return;
    }
    onClose();
  };

  return (
    <AnimatePresence>
      {card && (
        <motion.div
          key={card.id}
          role="dialog"
          aria-modal="true"
          aria-label={card.title}
          data-testid="expanded-card-sheet"
          data-no-tab-swipe="true"
          initial={{
            clipPath: computeContainerClipInset(card.origin, vp.w, vp.h),
            opacity: 0.92,
          }}
          animate={{
            clipPath: FULLSCREEN_CLIP_INSET,
            opacity: 1,
          }}
          exit={{
            clipPath: computeContainerClipInset(card.origin, vp.w, vp.h),
            opacity: 0.85,
          }}
          transition={{
            clipPath: { duration: 0.42, ease: [0.2, 0.9, 0.24, 1] },
            opacity: { duration: 0.24, ease: 'easeOut' },
          }}
          className="fixed inset-0 z-[44] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-hidden will-change-[clip-path,opacity]"
        >
          {/* Solid top bar safely clear of status bar & optional hero popup */}
          <header
            style={{
              paddingTop: heroSpaceReserved
                ? 'max(6.2rem, calc(var(--safe-top) + 5.75rem))'
                : 'max(0.75rem, calc(var(--safe-top) + 0.5rem))',
            }}
            className="shrink-0 bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] px-4 pb-3 flex items-center gap-3 transition-[padding-top] duration-200"
          >
            <button
              type="button"
              onClick={handleBack}
              aria-label="Retour à l'accueil"
              data-testid="expanded-card-back-btn"
              className="h-10 w-10 rounded-full flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] active:scale-90 transition-transform duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
            >
              <ArrowLeft className="h-[18px] w-[18px] stroke-[2]" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1 flex items-center gap-2.5">
              {card.coverUrl && (
                <ArtworkCover
                  src={card.coverUrl}
                  alt={card.title}
                  fallbackHue={card.fallbackHue}
                  roundedClass="rounded-[10px]"
                  className="w-8 h-8 shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="font-display text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] truncate leading-tight">
                  {card.kind === 'playlists' && activePlaylist ? activePlaylist.name : card.title}
                </p>
                {card.subtitle && !(card.kind === 'playlists' && activePlaylist) && (
                  <p className="text-[11.5px] text-[var(--text-muted)] truncate leading-snug">
                    {card.subtitle}
                  </p>
                )}
              </div>
            </div>
          </header>

          {/* Independent full-height scroll area inside the expanded card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.28, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 overflow-y-auto overscroll-contain soft-scroll px-4 sm:px-6 pt-5 pb-[max(2.5rem,calc(var(--safe-bottom)+1.75rem))]"
          >
            <div className="max-w-5xl mx-auto">
              {(card.kind === 'playlist' || card.kind === 'playlists') && (
                <PlaylistsView
                  tracks={tracks}
                  smartPlaylists={smartPlaylists}
                  customPlaylists={customPlaylists}
                  selectedPlaylist={card.kind === 'playlist' ? activePlaylist : innerPlaylistId ? activePlaylist : null}
                  onSelectPlaylist={(pl) => {
                    if (card.kind === 'playlist' && !pl) {
                      onClose();
                    } else {
                      setInnerPlaylistId(pl?.id ?? null);
                    }
                  }}
                  onPlayTrack={onPlayTrack}
                  onOpenCreateModal={onOpenCreateModal}
                  onDeletePlaylist={onDeletePlaylist}
                  onRemoveTrackFromPlaylist={onRemoveTrackFromPlaylist}
                  hideBackButton
                />
              )}

              {card.kind === 'library' && (
                <LibraryView
                  tracks={tracks}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  metrics={metrics}
                  customPlaylists={customPlaylists}
                  scanStatus={scanStatus}
                  isNativeAndroid={isNativeAndroid}
                  initialQuery={card.query ?? ''}
                  onPlayTrack={onPlayTrack}
                  onTogglePlay={onTogglePlay}
                  onToggleFavorite={onToggleFavorite}
                  onAddTrackToPlaylist={onAddTrackToPlaylist}
                  onImportAudio={onImportAudio}
                  onRescanDevice={onRescanDevice}
                />
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
