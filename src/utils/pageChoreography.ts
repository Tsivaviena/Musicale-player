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

export type ChoreographyKind =
  | 'bloom-zoom' // Accueil <-> Bibliothèque: outgoing slides softly left, incoming blooms slowly from small
  | 'card-rise' // Bibliothèque <-> Playlists: outgoing softens up-left, incoming rises calmly from below
  | 'aperture-depth' // Playlists <-> Paramètres: outgoing recedes gently, incoming glides smoothly from the side
  | 'silk-portal'; // Multi-tab direct jumps (e.g. Accueil <-> Paramètres, Paramètres <-> Bibliothèque)

export function resolveChoreography(fromTab: NavTab, toTab: NavTab): ChoreographyKind {
  const pair = [fromTab, toTab].sort().join(':');
  if (pair === 'home:library') return 'bloom-zoom';
  if (pair === 'library:playlists') return 'card-rise';
  if (pair === 'playlists:settings') return 'aperture-depth';
  return 'silk-portal';
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Monotonic, silky GPU transform endpoints for a single source -> destination pair
 * (`p = 0` at start, `p = 1` at rest). Always monotonic — zero oscillation or double-flash.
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
  const kind = resolveChoreography(fromTab, toTab);

  // Symmetric smooth fade right alongside the sine motion (zero frame-1 spike)
  const outOpacity = clamp01(1 - t);
  const inOpacity = clamp01(t);

  if (kind === 'bloom-zoom') {
    // Accueil -> Bibliothèque: Accueil glides gently left, Bibliothèque zooms calmly from small
    return {
      outgoing: {
        xPct: Number(lerp(0, -24 * dir, t).toFixed(3)),
        yPx: 0,
        scale: Number(lerp(1, 0.92, t).toFixed(4)),
        opacity: Number(outOpacity.toFixed(4)),
      },
      incoming: {
        xPct: Number(lerp(12 * dir, 0, t).toFixed(3)),
        yPx: Number(lerp(8, 0, t).toFixed(2)),
        scale: Number(lerp(0.76, 1, t).toFixed(4)),
        opacity: Number(inOpacity.toFixed(4)),
      },
    };
  }

  if (kind === 'card-rise') {
    // Bibliothèque -> Playlists: calm card-deck rise from below
    return {
      outgoing: {
        xPct: Number(lerp(0, -12 * dir, t).toFixed(3)),
        yPx: Number(lerp(0, -14 * dir, t).toFixed(2)),
        scale: Number(lerp(1, 0.91, t).toFixed(4)),
        opacity: Number(outOpacity.toFixed(4)),
      },
      incoming: {
        xPct: Number(lerp(6 * dir, 0, t).toFixed(3)),
        yPx: Number(lerp(46 * dir, 0, t).toFixed(2)),
        scale: Number(lerp(0.86, 1, t).toFixed(4)),
        opacity: Number(inOpacity.toFixed(4)),
      },
    };
  }

  if (kind === 'aperture-depth') {
    // Playlists -> Paramètres: gentle depth pullback + calm side glide
    return {
      outgoing: {
        xPct: Number(lerp(0, -12 * dir, t).toFixed(3)),
        yPx: 0,
        scale: Number(lerp(1, 0.88, t).toFixed(4)),
        opacity: Number(outOpacity.toFixed(4)),
      },
      incoming: {
        xPct: Number(lerp(28 * dir, 0, t).toFixed(3)),
        yPx: 0,
        scale: Number(lerp(0.92, 1, t).toFixed(4)),
        opacity: Number(inOpacity.toFixed(4)),
      },
    };
  }

  // Direct multi-tab jump (e.g. Accueil <-> Paramètres, Paramètres <-> Bibliothèque)
  return {
    outgoing: {
      xPct: Number(lerp(0, -16 * dir, t).toFixed(3)),
      yPx: Number(lerp(0, -8, t).toFixed(2)),
      scale: Number(lerp(1, 0.86, t).toFixed(4)),
      opacity: Number(outOpacity.toFixed(4)),
    },
    incoming: {
      xPct: Number(lerp(18 * dir, 0, t).toFixed(3)),
      yPx: Number(lerp(20, 0, t).toFixed(2)),
      scale: Number(lerp(0.82, 1, t).toFixed(4)),
      opacity: Number(inOpacity.toFixed(4)),
    },
  };
}
