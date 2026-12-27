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
 * Slow, organic, slightly elastic Material 3 Expressive spring calibrated for
 * graceful page-to-page choreography with a refined ~3% elastic overshoot.
 */
export const M3_SPRING_ELASTIC_PAGE = {
  type: 'spring' as const,
  stiffness: 155,
  damping: 18.5,
  mass: 1.05,
};

/**
 * Gentle settling spring used when snapping back after a short horizontal finger swipe.
 */
export const M3_SPRING_SWIPE_SETTLE = {
  type: 'spring' as const,
  stiffness: 175,
  damping: 20,
  mass: 1.0,
};

export type ChoreographyKind =
  | 'bloom-zoom' // Accueil <-> Bibliothèque: outgoing slides left, incoming blooms from small with elastic zoom
  | 'card-rise' // Bibliothèque <-> Playlists: outgoing softens up-left, incoming rises gracefully from below
  | 'aperture-depth' // Playlists <-> Paramètres: outgoing pulls into depth, incoming slides calmly from the side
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
 * Computes pure GPU-composited transforms (x%, y px, scale, opacity) for a single
 * transition progress `p` (0 = resting on `fromTab`, 1 = resting on `toTab`).
 *
 * Importantly, `p` is NOT clamped for spatial properties (x, y, scale) so spring
 * overshoot (e.g. 1.032) produces a genuine soft elastic bounce on arrival, while
 * opacity stays safely clamped to [0, 1].
 */
export function computePairTransforms(
  p: number,
  fromTab: NavTab,
  toTab: NavTab
): { outgoing: PageLayerTransform; incoming: PageLayerTransform } {
  const fromIdx = TAB_INDEX[fromTab];
  const toIdx = TAB_INDEX[toTab];
  const dir = toIdx >= fromIdx ? 1 : -1;
  const kind = resolveChoreography(fromTab, toTab);
  const alphaP = clamp01(p);
  // Subtle eased opacity so the outgoing page gracefully yields before overshoot lands
  const outOpacity = clamp01(1 - Math.pow(alphaP, 0.85) * 1.08);
  const inOpacity = clamp01(Math.pow(alphaP, 0.72) * 1.12);

  if (kind === 'bloom-zoom') {
    // Accueil -> Bibliothèque: Accueil slides slowly left, Bibliothèque blooms from small (0.72 -> 1 -> subtle elastic!)
    return {
      outgoing: {
        xPct: Number(lerp(0, -28 * dir, p).toFixed(3)),
        yPx: 0,
        scale: Number(lerp(1, 0.91, p).toFixed(4)),
        opacity: Number(outOpacity.toFixed(4)),
      },
      incoming: {
        xPct: Number(lerp(14 * dir, 0, p).toFixed(3)),
        yPx: Number(lerp(10, 0, p).toFixed(2)),
        scale: Number(lerp(0.72, 1, p).toFixed(4)),
        opacity: Number(inOpacity.toFixed(4)),
      },
    };
  }

  if (kind === 'card-rise') {
    // Bibliothèque -> Playlists: calm card-deck rise from below with elastic fan settle
    return {
      outgoing: {
        xPct: Number(lerp(0, -16 * dir, p).toFixed(3)),
        yPx: Number(lerp(0, -18 * dir, p).toFixed(2)),
        scale: Number(lerp(1, 0.88, p).toFixed(4)),
        opacity: Number(outOpacity.toFixed(4)),
      },
      incoming: {
        xPct: Number(lerp(8 * dir, 0, p).toFixed(3)),
        yPx: Number(lerp(56 * dir, 0, p).toFixed(2)),
        scale: Number(lerp(0.84, 1, p).toFixed(4)),
        opacity: Number(inOpacity.toFixed(4)),
      },
    };
  }

  if (kind === 'aperture-depth') {
    // Playlists -> Paramètres: outgoing pulls into calm depth, incoming glides elegantly from the side
    return {
      outgoing: {
        xPct: Number(lerp(0, -14 * dir, p).toFixed(3)),
        yPx: 0,
        scale: Number(lerp(1, 0.84, p).toFixed(4)),
        opacity: Number(outOpacity.toFixed(4)),
      },
      incoming: {
        xPct: Number(lerp(36 * dir, 0, p).toFixed(3)),
        yPx: 0,
        scale: Number(lerp(0.9, 1, p).toFixed(4)),
        opacity: Number(inOpacity.toFixed(4)),
      },
    };
  }

  // Multi-tab direct jump (e.g. Accueil <-> Paramètres, Paramètres <-> Bibliothèque):
  // zero whipping past intermediate tabs — smooth silk zoom portal straight between the two pages!
  return {
    outgoing: {
      xPct: Number(lerp(0, -20 * dir, p).toFixed(3)),
      yPx: Number(lerp(0, -10, p).toFixed(2)),
      scale: Number(lerp(1, 0.82, p).toFixed(4)),
      opacity: Number(outOpacity.toFixed(4)),
    },
    incoming: {
      xPct: Number(lerp(22 * dir, 0, p).toFixed(3)),
      yPx: Number(lerp(26, 0, p).toFixed(2)),
      scale: Number(lerp(0.78, 1, p).toFixed(4)),
      opacity: Number(inOpacity.toFixed(4)),
    },
  };
}
