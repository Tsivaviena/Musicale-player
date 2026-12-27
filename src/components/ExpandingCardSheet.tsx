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
 * Expressive Material 3 Container Transform sheet:
 * - Dimmed backdrop breathes behind the lifted card
 * - Card visibly expands out of its exact screen rect via GPU-composited clip-path
 * - Living cover veil cross-fades straight into the full-screen page contents inside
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

  const originClip = card
    ? computeContainerClipInset(card.origin, vp.w, vp.h)
    : FULLSCREEN_CLIP_INSET;

  return (
    <AnimatePresence>
      {card && (
        <div
          key={card.id}
          className="fixed inset-0 z-[44] pointer-events-none"
          data-no-tab-swipe="true"
        >
          {/* Breathing depth scrim so the card visibly rises off the screen */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 bg-black/32 dark:bg-black/62 pointer-events-auto"
            onClick={handleBack}
          />

          {/* Sculpted Container Transform shell */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={card.title}
            data-testid="expanded-card-sheet"
            initial={{
              clipPath: originClip,
              scale: 0.99,
              opacity: 0.94,
            }}
            animate={{
              clipPath: FULLSCREEN_CLIP_INSET,
              scale: 1,
              opacity: 1,
            }}
            exit={{
              clipPath: originClip,
              scale: 0.985,
              opacity: 0.9,
            }}
            transition={{
              clipPath: { duration: 0.46, ease: [0.16, 1, 0.3, 1] },
              scale: { duration: 0.44, ease: [0.16, 1, 0.3, 1] },
              opacity: { duration: 0.24, ease: 'easeOut' },
            }}
            className="absolute inset-0 bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-hidden pointer-events-auto shadow-[0_28px_72px_rgba(0,0,0,0.3)] will-change-[clip-path,transform,opacity]"
          >
            {/* Opening living artwork flash that dissolves cleanly into the revealed page */}
            {card.coverUrl && (
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0.92, scale: 1.06 }}
                animate={{ opacity: 0, scale: 1 }}
                exit={{ opacity: 0.8, scale: 1.04 }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute inset-0 z-30"
              >
                <ArtworkCover
                  src={card.coverUrl}
                  alt=""
                  roundedClass="rounded-none"
                  className="w-full h-full"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/72 via-black/24 to-transparent" />
              </motion.div>
            )}

            {/* Solid top header clear of status bar & optional hero popup */}
            <header
              style={{
                paddingTop: heroSpaceReserved
                  ? 'max(6.2rem, calc(var(--safe-top) + 5.75rem))'
                  : 'max(0.75rem, calc(var(--safe-top) + 0.5rem))',
              }}
              className="relative z-10 shrink-0 bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] px-4 pb-3 flex items-center gap-3 transition-[padding-top] duration-200"
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.88 }}
                onClick={handleBack}
                aria-label="Retour"
                data-testid="expanded-card-back-btn"
                className="h-10 w-10 rounded-full flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
              >
                <ArrowLeft className="h-[18px] w-[18px] stroke-[2]" aria-hidden="true" />
              </motion.button>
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

            {/* Inner content emerging gently upward straight from inside the card */}
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.965 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{
                duration: 0.34,
                delay: 0.08,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative z-10 flex-1 overflow-y-auto overscroll-contain soft-scroll px-4 sm:px-6 pt-5 pb-[max(2.5rem,calc(var(--safe-bottom)+1.75rem))] origin-top"
            >
              <div className="max-w-5xl mx-auto">
                {(card.kind === 'playlist' || card.kind === 'playlists') && (
                  <PlaylistsView
                    tracks={tracks}
                    smartPlaylists={smartPlaylists}
                    customPlaylists={customPlaylists}
                    selectedPlaylist={
                      card.kind === 'playlist'
                        ? activePlaylist
                        : innerPlaylistId
                        ? activePlaylist
                        : null
                    }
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
        </div>
      )}
    </AnimatePresence>
  );
}
