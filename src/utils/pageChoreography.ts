import type { NavTab } from '../types/music';

export const TAB_INDEX: Record<NavTab, number> = {
  home: 0,
  library: 1,
  playlists: 2,
  settings: 3,
};

export interface PageLayerTransform {
  xPct: number;
  yPx: number;
  scale: number;
  opacity: number;
}

/**
 * Ultra-slow, serene, single-curve symmetric timing (zero double-bounce,
 * zero overshoot reversal, zero front-loaded burst).
 */
export const PAGE_TRANSITION_DURATION_S = 0.75;
export const PAGE_TRANSITION_EASE = [0.37, 0, 0.63, 1] as const;

export function easeInOutSine(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

export const M3_CALM_PAGE_TRANSITION = {
  duration: PAGE_TRANSITION_DURATION_S,
  ease: PAGE_TRANSITION_EASE,
};

/**
 * Kept as named export for desktop / shared transitions so everything moves at
 * one harmonious, ultra-calm luxury pace with zero jerky rebound.
 */
export const M3_SPRING_ELASTIC_PAGE = M3_CALM_PAGE_TRANSITION;

export const M3_SPRING_SWIPE_SETTLE = {
  duration: 0.56,
  ease: PAGE_TRANSITION_EASE,
};

export type ChoreographyKind = 'glide-slide';

/**
 * Every tab transition (including Accueil <-> Paramètres) now shares one cohesive,
 * silky animated horizontal scroll-glide with soft parallax depth.
 */
export function resolveChoreography(_fromTab: NavTab, _toTab: NavTab): ChoreographyKind {
  return 'glide-slide';
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Monotonic, silky GPU horizontal scroll-glide (`p = 0` at start, `p = 1` at rest).
 * Outgoing page glides gently in parallax underneath while the incoming page sweeps
 * smoothly into view from the direction of navigation — zero vertical jumps, zero portals.
 */
export function computePairTransforms(
  p: number,
  fromTab: NavTab,
  toTab: NavTab
): { outgoing: PageLayerTransform; incoming: PageLayerTransform } {
  const t = clamp01(p);
  const fromIdx = TAB_INDEX[fromTab];
  const toIdx = TAB_INDEX[toTab];
  const dir = toIdx >= fromIdx ? 1 : -1;

  return {
    outgoing: {
      xPct: Number(lerp(0, -30 * dir, t).toFixed(3)),
      yPx: 0,
      scale: Number(lerp(1, 0.94, t).toFixed(4)),
      opacity: Number(clamp01(1 - t).toFixed(4)),
    },
    incoming: {
      xPct: Number(lerp(94 * dir, 0, t).toFixed(3)),
      yPx: 0,
      scale: Number(lerp(0.97, 1, t).toFixed(4)),
      opacity: Number(lerp(0.28, 1, t).toFixed(4)),
    },
  };
}
