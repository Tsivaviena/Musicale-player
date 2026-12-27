import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import type { AudioMetrics, Track } from '../types/music';
import { formatDuration } from '../utils/smartPlaylist';
import {
  computeDisplacedOffsetY,
  computeDropIndex,
  reorderList,
} from '../utils/queueOrder';
import { ArtworkCover } from './ArtworkCover';
import { WaveformBars } from './WaveformBars';

interface ReorderableQueueListProps {
  queue: Track[];
  currentTrackId: string;
  isPlaying: boolean;
  metrics?: AudioMetrics;
  showAlbum?: boolean;
  onSelectTrack: (track: Track) => void;
  onReorderQueue: (nextTrackIds: string[]) => void;
  /** Optional ref updated with last drag timestamp so parent sheets ignore ghost taps */
  draggedAtRef?: React.MutableRefObject<number>;
}

const LONG_PRESS_MS = 210;
const FALLBACK_ROW_HEIGHT = 64;

interface DragState {
  active: boolean;
  fromIndex: number;
  toIndex: number;
  pointerStartY: number;
  scrollStartTop: number;
  rowHeight: number;
  deltaY: number;
}

/**
 * Native-grade touch & desktop press-and-hold drag-to-reorder queue ("Liste"):
 * - Grab the grip handle to drag immediately (0ms delay), OR hold anywhere on a row (~210ms)
 * - Smooth GPU-only translate3d displacement previews the exact drop position at 60fps
 * - Cleanly avoids fighting horizontal player swipe and vertical list scroll
 */
export const ReorderableQueueList = memo(function ReorderableQueueList({
  queue,
  currentTrackId,
  isPlaying,
  metrics,
  showAlbum = false,
  onSelectTrack,
  onReorderQueue,
  draggedAtRef,
}: ReorderableQueueListProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const [dragVisual, setDragVisual] = useState<{
    from: number;
    to: number;
    offsetY: number;
  } | null>(null);

  const pendingRef = useRef<{
    timer: number | null;
    fromIndex: number;
    startX: number;
    startY: number;
    pointerId: number | null;
    scrollEl: HTMLElement | null;
  } | null>(null);

  const dragRef = useRef<DragState>({
    active: false,
    fromIndex: -1,
    toIndex: -1,
    pointerStartY: 0,
    scrollStartTop: 0,
    rowHeight: FALLBACK_ROW_HEIGHT,
    deltaY: 0,
  });

  const lastDragEndRef = useRef(0);
  const autoScrollRafRef = useRef<number | null>(null);
  const lastClientYRef = useRef(0);
  const scrollContainerRef = useRef<HTMLElement | null>(null);

  const stopAutoScroll = useCallback(() => {
    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  }, []);

  const clearPending = useCallback(() => {
    const p = pendingRef.current;
    if (p?.timer !== null && p?.timer !== undefined) {
      window.clearTimeout(p.timer);
    }
    pendingRef.current = null;
  }, []);

  const updateDragPosition = useCallback((clientY: number) => {
    const st = dragRef.current;
    if (!st.active) return;
    lastClientYRef.current = clientY;
    const scrollEl = scrollContainerRef.current;
    const scrollDelta = scrollEl ? scrollEl.scrollTop - st.scrollStartTop : 0;
    const rawDelta = clientY - st.pointerStartY + scrollDelta;
    const maxUp = -st.fromIndex * st.rowHeight;
    const maxDown = (queueRef.current.length - 1 - st.fromIndex) * st.rowHeight;
    const clampedDelta = Math.max(maxUp - 16, Math.min(maxDown + 16, rawDelta));
    const nextTo = computeDropIndex(
      st.fromIndex,
      clampedDelta,
      st.rowHeight,
      queueRef.current.length
    );

    st.deltaY = clampedDelta;
    st.toIndex = nextTo;
    setDragVisual({ from: st.fromIndex, to: nextTo, offsetY: clampedDelta });
  }, []);

  const finishDrag = useCallback(() => {
    clearPending();
    stopAutoScroll();
    const st = dragRef.current;
    if (!st.active) return;

    const from = st.fromIndex;
    const to = st.toIndex;
    st.active = false;
    st.fromIndex = -1;
    st.toIndex = -1;
    st.deltaY = 0;

    const now = performance.now();
    lastDragEndRef.current = now;
    if (draggedAtRef) draggedAtRef.current = now;
    setDragVisual(null);

    if (from >= 0 && to >= 0 && from !== to) {
      const nextTracks = reorderList(queueRef.current, from, to);
      onReorderQueue(nextTracks.map((t) => t.id));
    }
  }, [clearPending, stopAutoScroll, onReorderQueue, draggedAtRef]);

  const startAutoScrollLoop = useCallback(() => {
    stopAutoScroll();
    const tick = () => {
      const st = dragRef.current;
      const scrollEl = scrollContainerRef.current;
      if (!st.active || !scrollEl) return;

      const rect = scrollEl.getBoundingClientRect();
      const edgeZone = 54;
      const y = lastClientYRef.current;
      let speed = 0;

      if (y < rect.top + edgeZone) {
        const ratio = Math.min(1, (rect.top + edgeZone - y) / edgeZone);
        speed = -Math.round(ratio * 10);
      } else if (y > rect.bottom - edgeZone) {
        const ratio = Math.min(1, (y - (rect.bottom - edgeZone)) / edgeZone);
        speed = Math.round(ratio * 10);
      }

      if (speed !== 0) {
        scrollEl.scrollTop += speed;
        updateDragPosition(y);
      }
      autoScrollRafRef.current = window.requestAnimationFrame(tick);
    };
    autoScrollRafRef.current = window.requestAnimationFrame(tick);
  }, [stopAutoScroll, updateDragPosition]);

  const activateDrag = useCallback(
    (fromIndex: number, clientY: number, scrollEl: HTMLElement | null) => {
      const firstRect = rowRefs.current[0]?.getBoundingClientRect();
      const secondRect = rowRefs.current[1]?.getBoundingClientRect();
      let measuredHeight = FALLBACK_ROW_HEIGHT;
      if (firstRect && secondRect && secondRect.top > firstRect.top) {
        measuredHeight = secondRect.top - firstRect.top;
      } else if (firstRect && firstRect.height > 20) {
        measuredHeight = firstRect.height + 6;
      }

      scrollContainerRef.current = scrollEl;
      lastClientYRef.current = clientY;
      dragRef.current = {
        active: true,
        fromIndex,
        toIndex: fromIndex,
        pointerStartY: clientY,
        scrollStartTop: scrollEl ? scrollEl.scrollTop : 0,
        rowHeight: measuredHeight,
        deltaY: 0,
      };
      setDragVisual({ from: fromIndex, to: fromIndex, offsetY: 0 });
      try {
        navigator.vibrate?.(12);
      } catch {
        // Ignore devices without Vibration API
      }
      startAutoScrollLoop();
    },
    [startAutoScrollLoop]
  );

  // Global move/end listeners only attached for smooth cross-row tracking
  useEffect(() => {
    const onTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      if (dragRef.current.active) {
        ev.preventDefault();
        ev.stopPropagation();
        updateDragPosition(t.clientY);
        return;
      }
      const p = pendingRef.current;
      if (p) {
        if (Math.abs(t.clientX - p.startX) > 8 || Math.abs(t.clientY - p.startY) > 8) {
          clearPending();
        }
      }
    };

    const onMouseMove = (ev: MouseEvent) => {
      if (dragRef.current.active) {
        ev.preventDefault();
        updateDragPosition(ev.clientY);
        return;
      }
      const p = pendingRef.current;
      if (p) {
        if (Math.abs(ev.clientX - p.startX) > 8 || Math.abs(ev.clientY - p.startY) > 8) {
          clearPending();
        }
      }
    };

    const onEnd = () => finishDrag();

    window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onEnd);
    return () => {
      window.removeEventListener('touchmove', onTouchMove, { capture: true });
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onEnd);
      clearPending();
      stopAutoScroll();
    };
  }, [clearPending, finishDrag, stopAutoScroll, updateDragPosition]);

  const scheduleLongPress = (
    idx: number,
    clientX: number,
    clientY: number,
    target: HTMLElement | null
  ) => {
    clearPending();
    const scrollEl = (target?.closest('[data-sheet-scroll="true"]') as HTMLElement | null) ?? null;
    const timer = window.setTimeout(() => {
      pendingRef.current = null;
      activateDrag(idx, clientY, scrollEl);
    }, LONG_PRESS_MS);
    pendingRef.current = {
      timer,
      fromIndex: idx,
      startX: clientX,
      startY: clientY,
      pointerId: null,
      scrollEl,
    };
  };

  const beginHandleDrag = (
    idx: number,
    clientY: number,
    target: HTMLElement | null,
    e?: React.SyntheticEvent
  ) => {
    e?.stopPropagation();
    clearPending();
    const scrollEl = (target?.closest('[data-sheet-scroll="true"]') as HTMLElement | null) ?? null;
    activateDrag(idx, clientY, scrollEl);
  };

  const isDragging = dragVisual !== null;

  return (
    <div ref={listRef} data-testid="reorderable-queue-list" className="flex flex-col gap-1.5 select-none pb-4">
      <p className="text-[11.5px] text-[var(--text-muted)] px-2 pb-1 whitespace-nowrap truncate">
        Glissez la poignée ou maintenez un titre
      </p>
      {queue.map((item, idx) => {
        const isCurrent = item.id === currentTrackId;
        const isDragged = dragVisual?.from === idx;
        const shiftY = isDragging
          ? computeDisplacedOffsetY(
              idx,
              dragVisual.from,
              dragVisual.to,
              dragRef.current.rowHeight
            )
          : 0;

        const transform = isDragged
          ? `translate3d(0, ${dragVisual.offsetY.toFixed(1)}px, 0) scale(1.028)`
          : `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;

        return (
          <div
            key={item.id}
            ref={(el) => {
              rowRefs.current[idx] = el;
            }}
            data-testid={`queue-row-${idx}`}
            data-track-id={item.id}
            onTouchStart={(e) => {
              if (e.touches.length !== 1) return;
              const t = e.touches[0];
              scheduleLongPress(idx, t.clientX, t.clientY, e.target as HTMLElement | null);
            }}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              scheduleLongPress(idx, e.clientX, e.clientY, e.target as HTMLElement | null);
            }}
            onContextMenu={(e) => {
              if (isDragging) e.preventDefault();
            }}
            style={{
              transform,
              zIndex: isDragged ? 30 : 1,
              transition: isDragged
                ? 'box-shadow 160ms ease, background-color 160ms ease'
                : 'transform 190ms cubic-bezier(0.2, 0.9, 0.3, 1), background-color 160ms ease',
            }}
            className={`relative flex items-center gap-2.5 p-2 pr-3 rounded-[18px] will-change-transform ${
              isDragged
                ? 'bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-[0_18px_42px_-12px_rgba(0,0,0,0.28)] cursor-grabbing'
                : isCurrent
                ? 'bg-[var(--bg-surface)] border border-[var(--border-strong)]'
                : 'hover:bg-[var(--bg-surface-muted)]/60 border border-transparent'
            }`}
          >
            {/* Dedicated instant-drag grip handle */}
            <button
              type="button"
              data-no-sheet-drag="true"
              data-no-pane-swipe="true"
              data-testid={`queue-handle-${idx}`}
              aria-label={`Déplacer ${item.title} dans la liste`}
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                beginHandleDrag(idx, e.touches[0].clientY, e.target as HTMLElement | null, e);
              }}
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                beginHandleDrag(idx, e.clientY, e.target as HTMLElement | null, e);
              }}
              onClick={(e) => e.stopPropagation()}
              className="h-10 w-7 shrink-0 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing touch-none"
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (performance.now() - lastDragEndRef.current < 240) return;
                if (draggedAtRef && performance.now() - draggedAtRef.current < 220) return;
                onSelectTrack(item);
              }}
              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
            >
              <ArtworkCover
                src={item.artworkUrl}
                alt={item.title}
                fallbackHue={item.fallbackHue}
                roundedClass="rounded-[12px]"
                className="w-11 h-11"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium truncate text-[var(--text-primary)]">
                  {item.title}
                </p>
                <p className="text-[12px] text-[var(--text-secondary)] truncate">
                  {showAlbum
                    ? `${item.artist} · ${
                        item.album && !/^music$/i.test(item.album.trim())
                          ? item.album
                          : 'Bibliothèque locale'
                      }`
                    : item.artist}
                </p>
              </div>
              {isCurrent && metrics ? (
                <WaveformBars
                  bars={metrics.bars}
                  count={4}
                  isPlaying={isPlaying}
                  className="h-3.5 gap-[2px] text-[var(--text-primary)] shrink-0"
                />
              ) : (
                <span className="text-[11.5px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                  {formatDuration(item.duration)}
                </span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
});
