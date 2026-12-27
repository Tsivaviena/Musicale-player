import { memo, useEffect, useRef } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { Home, Library, ListMusic, Settings } from 'lucide-react';
import type { NavTab } from '../types/music';
import { computeDockLeanAngle, M3_SPRING_BOUNCY } from '../utils/m3Motion';
import { M3_CALM_PAGE_TRANSITION } from '../utils/pageChoreography';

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

function computeArch(
  p: number,
  span: { from: number; to: number }
): { arch: number; dist: number; dir: number } {
  const delta = span.to - span.from;
  if (Math.abs(delta) >= 0.05) {
    const rawU = (p - span.from) / delta;
    if (rawU >= -0.02 && rawU <= 1.02) {
      const u = Math.max(0, Math.min(1, rawU));
      return {
        arch: Math.sin(Math.PI * u),
        dist: Math.min(3, Math.abs(delta)),
        dir: delta >= 0 ? 1 : -1,
      };
    }
  }
  // Fallback for live 1:1 horizontal finger drags between adjacent tabs
  const frac = p - Math.floor(p);
  return {
    arch: Math.sin(Math.PI * frac),
    dist: 1,
    dir: frac > 0.5 ? -1 : 1,
  };
}

/**
 * Expressive Material 3 Floating Navigation Dock:
 * - Restores signature liquid water-droplet stretch/squish, capsule tilt, and bouncy icon response
 * - Driven strictly by ONE unified GPU progress clock (zero fighting tweens, zero flicker, zero re-renders)
 */
export const MobileFloatingDock = memo(function MobileFloatingDock({
  activeTab,
  liveTabProgress,
  onSelectTab,
}: MobileFloatingDockProps) {
  const activeIdx = Math.max(0, DOCK_ITEMS.findIndex((i) => i.id === activeTab));
  const prevIdxRef = useRef(activeIdx);
  const spanRef = useRef<{ from: number; to: number }>({
    from: activeIdx,
    to: activeIdx,
  });

  const localProgress = useMotionValue<number>(activeIdx);
  const sourceProgress = liveTabProgress ?? localProgress;

  const dropletX = useTransform(
    sourceProgress,
    (p) => `${Math.max(0, Math.min(3, p)) * 100}%`
  );
  const dropletScaleX = useTransform(sourceProgress, (p) => {
    const { arch, dist } = computeArch(p, spanRef.current);
    const maxBoost = Math.min(0.46, 0.22 + dist * 0.08);
    return Number((1 + arch * maxBoost).toFixed(4));
  });
  const dropletScaleY = useTransform(sourceProgress, (p) => {
    const { arch, dist } = computeArch(p, spanRef.current);
    const maxSquish = Math.min(0.18, 0.08 + dist * 0.032);
    return Number((1 - arch * maxSquish).toFixed(4));
  });
  const capsuleRotate = useTransform(sourceProgress, (p) => {
    const span = spanRef.current;
    const delta = span.to - span.from;
    const { arch } = computeArch(p, span);
    if (arch < 0.001 || Math.abs(delta) < 0.05) return 0;
    return Number((arch * computeDockLeanAngle(span.from, span.to)).toFixed(3));
  });

  useEffect(() => {
    if (prevIdxRef.current === activeIdx) return;
    spanRef.current = {
      from: sourceProgress.get(),
      to: activeIdx,
    };
    prevIdxRef.current = activeIdx;
    if (liveTabProgress) return;

    const ctrl = animate(localProgress, activeIdx, M3_CALM_PAGE_TRANSITION);
    return () => ctrl.stop();
  }, [activeIdx, liveTabProgress, localProgress, sourceProgress]);

  const handleSelect = (tab: NavTab, idx: number) => {
    if (idx !== activeIdx) {
      spanRef.current = {
        from: sourceProgress.get(),
        to: idx,
      };
    }
    onSelectTab(tab, idx);
  };

  return (
    <div
      className="md:hidden fixed left-3.5 right-3.5 bottom-dock-safe z-40 pointer-events-none flex justify-center"
      data-testid="mobile-floating-dock"
    >
      <motion.nav
        aria-label="Navigation mobile"
        style={{ rotate: capsuleRotate }}
        className="pointer-events-auto relative w-full max-w-[440px] h-[64px] rounded-[32px] overflow-hidden m3-dock-surface px-1.5 py-1.5 will-change-transform origin-center"
      >
        {/* Expressive liquid droplet pill synchronized 1:1 with the unified progress clock */}
        <div
          className="absolute inset-x-1.5 inset-y-1.5 pointer-events-none"
          aria-hidden="true"
        >
          <motion.div
            data-testid="dock-liquid-droplet"
            style={{
              width: '25%',
              height: '100%',
              x: dropletX,
            }}
            className="relative will-change-transform px-0.5 py-0.5"
          >
            <motion.div
              style={{
                scaleX: dropletScaleX,
                scaleY: dropletScaleY,
              }}
              className="w-full h-full rounded-[24px] m3-dynamic-pill will-change-transform origin-center"
            />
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
                whileTap={{ scale: 0.9 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => handleSelect(item.id, idx)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[24px] h-[52px] cursor-pointer transition-colors duration-300 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <motion.span
                  animate={{
                    scale: active ? 1.12 : 0.94,
                    y: active ? -1.5 : 0,
                  }}
                  transition={M3_SPRING_BOUNCY}
                  className="flex items-center justify-center will-change-transform"
                >
                  <Icon
                    className={`h-[19px] w-[19px] ${active ? 'stroke-[2.2]' : 'stroke-[1.6]'}`}
                    aria-hidden="true"
                  />
                </motion.span>
                <motion.span
                  animate={{
                    opacity: active ? 1 : 0.7,
                    y: active ? 0 : 0.5,
                  }}
                  transition={{ duration: 0.36, ease: [0.37, 0, 0.63, 1] }}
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
