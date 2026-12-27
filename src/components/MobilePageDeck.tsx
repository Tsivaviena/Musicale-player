import { useEffect, useLayoutEffect, useRef } from 'react';
import { type MotionValue } from 'framer-motion';
import type { NavTab } from '../types/music';
import {
  computePairTransforms,
  easeInOutSine,
  M3_SPRING_SWIPE_SETTLE,
  PAGE_TRANSITION_DURATION_S,
  TAB_INDEX,
  type PageLayerTransform,
} from '../utils/pageChoreography';

interface MobilePageDeckProps {
  activeTab: NavTab;
  dockProgress: MotionValue<number>;
  swipeStateRef: React.MutableRefObject<{
    active: boolean;
    fromTab: NavTab;
    toTab: NavTab;
    progress: number;
  } | null>;
  showHeroPlayer: boolean;
  paneRefs: React.MutableRefObject<Partial<Record<NavTab, HTMLDivElement | null>>>;
  onPaneScroll: (tab: NavTab, scrollTop: number) => void;
  renderPane: (tab: NavTab) => React.ReactNode;
}

const ALL_TABS: readonly NavTab[] = ['home', 'library', 'playlists', 'settings'];

function formatTransform(t: PageLayerTransform): string {
  return `translate3d(${t.xPct.toFixed(3)}%, ${t.yPx.toFixed(2)}px, 0) scale(${t.scale.toFixed(4)})`;
}

function applyDirectStyle(
  el: HTMLDivElement | null | undefined,
  t: PageLayerTransform,
  zIndex: number,
  visible: boolean,
  pointerEvents: 'auto' | 'none'
) {
  if (!el) return;
  el.style.transform = formatTransform(t);
  el.style.opacity = t.opacity.toFixed(4);
  el.style.zIndex = String(zIndex);
  el.style.visibility = visible ? 'visible' : 'hidden';
  el.style.pointerEvents = pointerEvents;
}

/**
 * Flicker-free, zero-state-churn stacked GPU page deck.
 *
 * All transitions manipulate element GPU transforms and the dock indicator
 * inside a SINGLE unified requestAnimationFrame loop anchored to the first
 * painted frame, using a symmetric easeInOutSine curve (1.15s).
 * Guarantees strictly monotonic progress, zero sudden jump, zero drift, zero double-flash.
 */
export function MobilePageDeck({
  activeTab,
  dockProgress,
  swipeStateRef,
  showHeroPlayer,
  paneRefs,
  onPaneScroll,
  renderPane,
}: MobilePageDeckProps) {
  const lastTabRef = useRef<NavTab>(activeTab);
  const rafRef = useRef<number | null>(null);
  const activePairRef = useRef<{ from: NavTab; to: NavTab } | null>(null);

  const stopAnim = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  // Set crisp resting styles on first mount only
  useLayoutEffect(() => {
    for (const tab of ALL_TABS) {
      const isCurrent = tab === activeTab;
      applyDirectStyle(
        paneRefs.current[tab],
        { xPct: 0, yPx: 0, scale: 1, opacity: isCurrent ? 1 : 0 },
        isCurrent ? 10 : 1,
        isCurrent,
        isCurrent ? 'auto' : 'none'
      );
    }
    dockProgress.set(TAB_INDEX[activeTab]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Run one seamless, ultra-slow, single-clock GPU animation on every tab switch
  useLayoutEffect(() => {
    const prev = lastTabRef.current;
    if (prev === activeTab) return;
    lastTabRef.current = activeTab;

    stopAnim();

    const liveSwipe = swipeStateRef.current;
    const isContinuingSwipe = Boolean(
      liveSwipe && liveSwipe.fromTab === prev && liveSwipe.toTab === activeTab
    );
    const startP = isContinuingSwipe
      ? Math.max(0, Math.min(0.95, liveSwipe!.progress))
      : 0;
    swipeStateRef.current = null;
    activePairRef.current = { from: prev, to: activeTab };

    const fromEl = paneRefs.current[prev];
    const toEl = paneRefs.current[activeTab];
    const startDockIdx = dockProgress.get();
    const targetDockIdx = TAB_INDEX[activeTab];

    // Immediately hide any unrelated idle panes so GPU only composites 2 layers
    for (const tab of ALL_TABS) {
      if (tab !== prev && tab !== activeTab) {
        applyDirectStyle(
          paneRefs.current[tab],
          { xPct: 0, yPx: 0, scale: 1, opacity: 0 },
          1,
          false,
          'none'
        );
      }
    }

    // Apply exact starting frame synchronously before browser paints (ZERO flash!)
    const initial = computePairTransforms(startP, prev, activeTab);
    applyDirectStyle(fromEl, initial.outgoing, 10, true, 'none');
    applyDirectStyle(toEl, initial.incoming, 20, true, 'auto');

    const durationMs =
      (isContinuingSwipe
        ? Math.max(0.45, (1 - startP) * M3_SPRING_SWIPE_SETTLE.duration)
        : PAGE_TRANSITION_DURATION_S) * 1000;

    let firstFrameTs: number | null = null;
    const tick = (now: number) => {
      // Anchor t=0 on the FIRST actual animation frame so a heavy React commit
      // never causes the animation to skip forward in a sudden jump.
      if (firstFrameTs === null) {
        firstFrameTs = now;
      }
      const raw = Math.min(1, Math.max(0, (now - firstFrameTs) / durationMs));
      const eased = easeInOutSine(raw);
      const p = startP + (1 - startP) * eased;

      const step = computePairTransforms(p, prev, activeTab);
      applyDirectStyle(fromEl, step.outgoing, 10, true, 'none');
      applyDirectStyle(toEl, step.incoming, 20, true, 'auto');
      dockProgress.set(startDockIdx + (targetDockIdx - startDockIdx) * eased);

      if (raw < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        if (
          activePairRef.current?.from === prev &&
          activePairRef.current?.to === activeTab
        ) {
          applyDirectStyle(
            fromEl,
            { xPct: 0, yPx: 0, scale: 1, opacity: 0 },
            1,
            false,
            'none'
          );
          applyDirectStyle(
            toEl,
            { xPct: 0, yPx: 0, scale: 1, opacity: 1 },
            10,
            true,
            'auto'
          );
          dockProgress.set(targetDockIdx);
          activePairRef.current = null;
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [activeTab, dockProgress, paneRefs, swipeStateRef]);

  // Clean up rAF only on unmount (never mid-transition!)
  useEffect(() => stopAnim, []);

  // Expose live direct-DOM swipe bridge for 1:1 horizontal finger drags
  useEffect(() => {
    const win = window as Window & {
      __tucanaDeckBridge?: {
        startSwipe: (from: NavTab, to: NavTab) => void;
        moveSwipe: (from: NavTab, to: NavTab, p: number) => void;
        cancelSwipe: () => void;
      };
    };
    win.__tucanaDeckBridge = {
      startSwipe: (from, to) => {
        stopAnim();
        activePairRef.current = { from, to };
        for (const tab of ALL_TABS) {
          if (tab !== from && tab !== to) {
            applyDirectStyle(
              paneRefs.current[tab],
              { xPct: 0, yPx: 0, scale: 1, opacity: 0 },
              1,
              false,
              'none'
            );
          }
        }
        const start = computePairTransforms(0, from, to);
        applyDirectStyle(paneRefs.current[from], start.outgoing, 10, true, 'none');
        applyDirectStyle(paneRefs.current[to], start.incoming, 20, true, 'none');
      },
      moveSwipe: (from, to, p) => {
        const clampedP = Math.max(0, Math.min(1, p));
        const step = computePairTransforms(clampedP, from, to);
        applyDirectStyle(paneRefs.current[from], step.outgoing, 10, true, 'none');
        applyDirectStyle(paneRefs.current[to], step.incoming, 20, true, 'none');
        const fi = TAB_INDEX[from];
        const ti = TAB_INDEX[to];
        dockProgress.set(fi + (ti - fi) * clampedP);
      },
      cancelSwipe: () => {
        const pair = activePairRef.current;
        if (!pair) return;
        const { from, to } = pair;
        const fromEl = paneRefs.current[from];
        const toEl = paneRefs.current[to];
        const startOpacity = parseFloat(toEl?.style.opacity || '0') || 0;
        const startP = Math.max(0, Math.min(1, startOpacity));
        const startDockIdx = dockProgress.get();
        const targetDockIdx = TAB_INDEX[from];

        stopAnim();

        const durationMs = Math.max(0.3, startP * M3_SPRING_SWIPE_SETTLE.duration) * 1000;
        let firstFrameTs: number | null = null;
        const tick = (now: number) => {
          if (firstFrameTs === null) firstFrameTs = now;
          const raw = Math.min(1, Math.max(0, (now - firstFrameTs) / durationMs));
          const eased = easeInOutSine(raw);
          const p = startP * (1 - eased);

          const step = computePairTransforms(p, from, to);
          applyDirectStyle(fromEl, step.outgoing, 10, true, 'none');
          applyDirectStyle(toEl, step.incoming, 20, true, 'none');
          dockProgress.set(startDockIdx + (targetDockIdx - startDockIdx) * eased);

          if (raw < 1) {
            rafRef.current = requestAnimationFrame(tick);
          } else {
            rafRef.current = null;
            applyDirectStyle(
              toEl,
              { xPct: 0, yPx: 0, scale: 1, opacity: 0 },
              1,
              false,
              'none'
            );
            applyDirectStyle(
              fromEl,
              { xPct: 0, yPx: 0, scale: 1, opacity: 1 },
              10,
              true,
              'auto'
            );
            dockProgress.set(targetDockIdx);
            activePairRef.current = null;
          }
        };
        rafRef.current = requestAnimationFrame(tick);
      },
    };
    return () => {
      delete win.__tucanaDeckBridge;
    };
  }, [dockProgress, paneRefs]);

  return (
    <div
      data-testid="mobile-tab-pager"
      className="md:hidden relative h-[100dvh] w-full overflow-hidden bg-[var(--bg-canvas)]"
    >
      {ALL_TABS.map((tab) => {
        const isCurrent = tab === activeTab;
        // CONSTANT per-pane padding-top — zero layout reflow on any tab switch
        const topPadClass =
          tab !== 'settings' && showHeroPlayer
            ? 'pt-[max(9.9rem,calc(var(--safe-top)+9.3rem))]'
            : 'pt-[max(4.3rem,calc(var(--safe-top)+3.75rem))]';

        return (
          <div
            key={tab}
            ref={(el) => {
              paneRefs.current[tab] = el;
            }}
            onScroll={(e) => onPaneScroll(tab, e.currentTarget.scrollTop)}
            data-testid={`mobile-pane-${tab}`}
            aria-hidden={!isCurrent}
            className={`absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--bg-canvas)] px-4 sm:px-6 pb-[max(6.2rem,calc(var(--safe-bottom)+5.6rem))] origin-center will-change-transform [contain:layout_style_paint] ${topPadClass}`}
          >
            {renderPane(tab)}
          </div>
        );
      })}
    </div>
  );
}
