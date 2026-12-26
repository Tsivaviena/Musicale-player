import { memo, useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { Home, Library, ListMusic, Settings } from 'lucide-react';
import type { NavTab } from '../types/music';
import { computeDropletKeyframes } from '../utils/dockMotion';
import { computeDockLeanAngle, M3_SPRING_BOUNCY, M3_SPRING_DETENT } from '../utils/m3Motion';

interface MobileFloatingDockProps {
  activeTab: NavTab;
  liveTabProgress?: MotionValue<number>;
  onSelectTab: (tab: NavTab, originIndex: number) => void;
}

const DOCK_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'library', label: 'Bibliothèque', icon: Library },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'settings', label: 'Paramètres', icon: Settings },
];

/**
 * Material 3 Expressive Liquid Morphing Floating Dock:
 * - Dynamic artwork-tinted liquid droplet pill tracks finger swipes 1:1 AND stretches
 *   organically (squash/stretch + radius morph) across taps.
 * - Whole floating capsule performs a tactile magnetic tilt toward the destination tab.
 * - Active icon executes a joyful M3 spring hop + micro-tilt while inactive icons recede.
 */
export const MobileFloatingDock = memo(function MobileFloatingDock({
  activeTab,
  liveTabProgress,
  onSelectTab,
}: MobileFloatingDockProps) {
  const activeIdx = Math.max(0, DOCK_ITEMS.findIndex((i) => i.id === activeTab));
  const prevIdxRef = useRef(activeIdx);

  const localProgress = useMotionValue<number>(activeIdx);
  const sourceProgress = liveTabProgress ?? localProgress;

  const dropletX = useTransform(sourceProgress, (p) => `${Math.max(0, Math.min(3, p)) * 100}%`);
  const dropletScaleX = useMotionValue(1);
  const dropletScaleY = useMotionValue(1);
  const capsuleRotate = useMotionValue(0);
  const capsuleScaleX = useMotionValue(1);
  const capsuleScaleY = useMotionValue(1);
  const [dropletRadius, setDropletRadius] = useState('24px');

  // Real-time liquid droplet elongation during horizontal screen dragging
  useMotionValueEvent(sourceProgress, 'change', (latest) => {
    const frac = Math.abs(latest - Math.round(latest));
    if (frac > 0.018) {
      const wave = Math.sin(Math.min(1, frac * 2) * Math.PI * 0.5);
      dropletScaleX.set(1 + wave * 0.34);
      dropletScaleY.set(1 - wave * 0.13);
    }
  });

  // Expressive spring choreography when jumping across tabs
  useEffect(() => {
    const prevIdx = prevIdxRef.current;
    if (prevIdx === activeIdx) return;
    prevIdxRef.current = activeIdx;

    const frames = computeDropletKeyframes(prevIdx, activeIdx);
    const lean = computeDockLeanAngle(prevIdx, activeIdx);

    const moveCtrl = liveTabProgress
      ? null
      : animate(localProgress, activeIdx, M3_SPRING_DETENT);

    const sxCtrl = animate(dropletScaleX, [1, Math.min(1.44, frames.scaleX[1] * 1.12), 0.94, 1], {
      duration: 0.42,
      ease: [0.22, 1, 0.36, 1],
    });
    const syCtrl = animate(dropletScaleY, [1, Math.max(0.84, frames.scaleY[1] * 0.94), 1.04, 1], {
      duration: 0.42,
      ease: [0.22, 1, 0.36, 1],
    });
    const leanCtrl = animate(capsuleRotate, [0, lean, lean * -0.22, 0], {
      duration: 0.48,
      ease: [0.22, 1, 0.36, 1],
    });
    const cSxCtrl = animate(capsuleScaleX, [1, 1.022, 0.994, 1], {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1],
    });
    const cSyCtrl = animate(capsuleScaleY, [1, 0.972, 1.012, 1], {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1],
    });

    setDropletRadius('999px');
    const t = window.setTimeout(() => setDropletRadius('24px'), 320);

    return () => {
      moveCtrl?.stop();
      sxCtrl.stop();
      syCtrl.stop();
      leanCtrl.stop();
      cSxCtrl.stop();
      cSyCtrl.stop();
      window.clearTimeout(t);
    };
  }, [
    activeIdx,
    liveTabProgress,
    localProgress,
    dropletScaleX,
    dropletScaleY,
    capsuleRotate,
    capsuleScaleX,
    capsuleScaleY,
  ]);

  return (
    <div
      className="md:hidden fixed left-3.5 right-3.5 bottom-dock-safe z-40 pointer-events-none flex justify-center"
      data-testid="mobile-floating-dock"
    >
      <motion.nav
        aria-label="Navigation mobile"
        style={{
          rotate: capsuleRotate,
          scaleX: capsuleScaleX,
          scaleY: capsuleScaleY,
          transformOrigin: '50% 100%',
        }}
        className="pointer-events-auto relative w-full max-w-[440px] h-[64px] rounded-[32px] overflow-hidden backdrop-blur-md m3-dock-surface px-1.5 py-1.5 will-change-transform"
      >
        {/* Dynamic artwork-tinted liquid droplet indicator */}
        <div className="absolute inset-x-1.5 inset-y-1.5 pointer-events-none" aria-hidden="true">
          <motion.div
            data-testid="dock-liquid-droplet"
            style={{
              width: '25%',
              height: '100%',
              x: dropletX,
              scaleX: dropletScaleX,
              scaleY: dropletScaleY,
              borderRadius: dropletRadius,
              transformOrigin: '50% 50%',
            }}
            className="relative will-change-transform transition-[border-radius] duration-250 px-0.5 py-0.5"
          >
            <div className="w-full h-full rounded-[inherit] m3-dynamic-pill" />
          </motion.div>
        </div>

        <div className="relative z-10 grid grid-cols-4 items-center h-full">
          {DOCK_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.84 }}
                transition={M3_SPRING_BOUNCY}
                onClick={() => onSelectTab(item.id, idx)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[24px] h-[52px] cursor-pointer transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <motion.span
                  animate={
                    active
                      ? { scale: 1.2, y: -2, rotate: [0, -10, 5, 0] }
                      : { scale: 0.92, y: 0.5, rotate: 0 }
                  }
                  transition={
                    active
                      ? {
                          scale: M3_SPRING_BOUNCY,
                          y: M3_SPRING_BOUNCY,
                          rotate: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
                        }
                      : M3_SPRING_DETENT
                  }
                  className="flex items-center justify-center"
                >
                  <Icon
                    className={`h-[19px] w-[19px] ${active ? 'stroke-[2.3]' : 'stroke-[1.6]'}`}
                    aria-hidden="true"
                  />
                </motion.span>
                <motion.span
                  animate={{
                    opacity: active ? 1 : 0.72,
                    y: active ? -1 : 0.5,
                    scale: active ? 1.04 : 0.95,
                  }}
                  transition={M3_SPRING_DETENT}
                  className={`text-[10px] leading-none truncate max-w-full px-1 ${
                    active ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </motion.span>
              </motion.button>
            );
          })}
        </div>
      </motion.nav>
    </div>
  );
});
