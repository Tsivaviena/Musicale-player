import { useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import type { NavTab } from '../types/music';
import {
  computePairTransforms,
  M3_SPRING_ELASTIC_PAGE,
  TAB_INDEX,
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

function useLayerMotion(
  tab: NavTab,
  pairProgress: MotionValue<number>,
  fromTab: NavTab,
  toTab: NavTab,
  isTransitioning: boolean
) {
  const x = useTransform(pairProgress, (p) => {
    if (!isTransitioning) return '0%';
    const t = computePairTransforms(p, fromTab, toTab);
    if (tab === fromTab) return `${t.outgoing.xPct}%`;
    if (tab === toTab) return `${t.incoming.xPct}%`;
    return '0%';
  });
  const y = useTransform(pairProgress, (p) => {
    if (!isTransitioning) return 0;
    const t = computePairTransforms(p, fromTab, toTab);
    if (tab === fromTab) return t.outgoing.yPx;
    if (tab === toTab) return t.incoming.yPx;
    return 0;
  });
  const scale = useTransform(pairProgress, (p) => {
    if (!isTransitioning) return 1;
    const t = computePairTransforms(p, fromTab, toTab);
    if (tab === fromTab) return t.outgoing.scale;
    if (tab === toTab) return t.incoming.scale;
    return 1;
  });
  const opacity = useTransform(pairProgress, (p) => {
    if (!isTransitioning) return tab === toTab ? 1 : 0;
    const t = computePairTransforms(p, fromTab, toTab);
    if (tab === fromTab) return t.outgoing.opacity;
    if (tab === toTab) return t.incoming.opacity;
    return 0;
  });
  return { x, y, scale, opacity };
}

/**
 * Stacked GPU-only page deck performing distinct, slow, elastic Material 3 Expressive
 * choreographies for every transition pair (zero whipping past intermediate tabs,
 * zero padding-top layout reflows, only 1-2 visible layers for minimal RAM/GPU use!).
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
  const [pair, setPair] = useState<{
    from: NavTab;
    to: NavTab;
    active: boolean;
    rev: number;
  }>({
    from: activeTab,
    to: activeTab,
    active: false,
    rev: 0,
  });

  const pairProgress = useMotionValue<number>(1);
  const lastTabRef = useRef<NavTab>(activeTab);
  const controlsRef = useRef<ReturnType<typeof animate> | null>(null);
  const dockControlsRef = useRef<ReturnType<typeof animate> | null>(null);

  // Trigger bespoke slow elastic pair transition whenever activeTab changes
  useEffect(() => {
    const prev = lastTabRef.current;
    if (prev === activeTab) return;
    lastTabRef.current = activeTab;

    controlsRef.current?.stop();
    dockControlsRef.current?.stop();

    const liveSwipe = swipeStateRef.current;
    const startP =
      liveSwipe && liveSwipe.fromTab === prev && liveSwipe.toTab === activeTab
        ? Math.max(0, Math.min(0.95, liveSwipe.progress))
        : 0;
    swipeStateRef.current = null;

    pairProgress.set(startP);
    setPair((cur) => ({
      from: prev,
      to: activeTab,
      active: true,
      rev: cur.rev + 1,
    }));

    const targetDockIdx = TAB_INDEX[activeTab];
    dockControlsRef.current = animate(dockProgress, targetDockIdx, M3_SPRING_ELASTIC_PAGE);

    controlsRef.current = animate(pairProgress, 1, {
      ...M3_SPRING_ELASTIC_PAGE,
      onComplete: () => {
        setPair((cur) => (cur.to === activeTab ? { ...cur, from: activeTab, active: false } : cur));
      },
    });

    return () => {
      controlsRef.current?.stop();
      dockControlsRef.current?.stop();
    };
  }, [activeTab, dockProgress, pairProgress, swipeStateRef]);

  const homeMotion = useLayerMotion('home', pairProgress, pair.from, pair.to, pair.active);
  const libMotion = useLayerMotion('library', pairProgress, pair.from, pair.to, pair.active);
  const plMotion = useLayerMotion('playlists', pairProgress, pair.from, pair.to, pair.active);
  const setMotion = useLayerMotion('settings', pairProgress, pair.from, pair.to, pair.active);

  const motions: Record<NavTab, typeof homeMotion> = {
    home: homeMotion,
    library: libMotion,
    playlists: plMotion,
    settings: setMotion,
  };

  // Expose live pair progress to parent for smooth 1:1 finger swipe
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
        controlsRef.current?.stop();
        dockControlsRef.current?.stop();
        pairProgress.set(0);
        setPair((cur) => ({ from, to, active: true, rev: cur.rev + 1 }));
      },
      moveSwipe: (from, to, p) => {
        pairProgress.set(p);
        const fi = TAB_INDEX[from];
        const ti = TAB_INDEX[to];
        dockProgress.set(fi + (ti - fi) * p);
      },
      cancelSwipe: () => {
        controlsRef.current?.stop();
        controlsRef.current = animate(pairProgress, 0, {
          ...M3_SPRING_ELASTIC_PAGE,
          onComplete: () => {
            setPair((cur) => ({ ...cur, to: cur.from, active: false }));
          },
        });
        dockControlsRef.current?.stop();
        dockControlsRef.current = animate(
          dockProgress,
          TAB_INDEX[lastTabRef.current],
          M3_SPRING_ELASTIC_PAGE
        );
      },
    };
    return () => {
      delete win.__tucanaDeckBridge;
    };
  }, [dockProgress, pairProgress]);

  return (
    <div
      data-testid="mobile-tab-pager"
      className="md:hidden relative h-[100dvh] w-full overflow-hidden bg-[var(--bg-canvas)]"
    >
      {ALL_TABS.map((tab) => {
        const isCurrent = tab === activeTab;
        const isParticipating = pair.active
          ? tab === pair.from || tab === pair.to
          : isCurrent;
        const isIncoming = pair.active && tab === pair.to;
        const motionStyle = motions[tab];
        // CONSTANT per-pane padding-top — eliminates the layout reflow saccade on Settings switches!
        const topPadClass =
          tab !== 'settings' && showHeroPlayer
            ? 'pt-[max(9.9rem,calc(var(--safe-top)+9.3rem))]'
            : 'pt-[max(4.3rem,calc(var(--safe-top)+3.75rem))]';

        return (
          <motion.div
            key={tab}
            ref={(el) => {
              paneRefs.current[tab] = el;
            }}
            onScroll={(e) => onPaneScroll(tab, e.currentTarget.scrollTop)}
            data-testid={`mobile-pane-${tab}`}
            aria-hidden={!isCurrent}
            style={{
              x: motionStyle.x,
              y: motionStyle.y,
              scale: motionStyle.scale,
              opacity: motionStyle.opacity,
              zIndex: isIncoming ? 20 : isCurrent ? 10 : 5,
              visibility: isParticipating ? 'visible' : 'hidden',
              pointerEvents: isCurrent && !pair.active ? 'auto' : isIncoming ? 'auto' : 'none',
            }}
            className={`absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--bg-canvas)] px-4 sm:px-6 pb-[max(6.2rem,calc(var(--safe-bottom)+5.6rem))] origin-center will-change-transform [contain:layout_style_paint] ${topPadClass}`}
          >
            {renderPane(tab)}
          </motion.div>
        );
      })}
    </div>
  );
}
