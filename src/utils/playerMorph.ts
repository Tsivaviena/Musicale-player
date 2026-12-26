import type { PlayerSurface } from './dockMotion';

/**
 * Continuous morph progress space for the single unified mobile player surface:
 *   -1  => 'dock'       (compact pill resting right above the bottom floating dock)
 *    0  => 'fullscreen' (full-viewport Material 3 Expressive player)
 *   +1  => 'hero'       (compact top card parked neatly at the top of Accueil)
 */
export function surfaceToMorphProgress(surface: PlayerSurface): number {
  switch (surface) {
    case 'dock':
      return -1;
    case 'hero':
      return 1;
    case 'fullscreen':
    default:
      return 0;
  }
}

export interface MorphGeometry {
  top: number;
  left: number;
  width: number;
  height: number;
  borderRadius: number;
  backdropOpacity: number;
  dockBarOpacity: number;
  heroBarOpacity: number;
  fullContentOpacity: number;
  fullContentScale: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes exact interpolated frame geometry for the unified single-DOM player
 * so dragging UP from dock -> fullscreen -> hero (and reverse) is 100% continuous.
 */
export function computeMorphGeometry(
  rawProgress: number,
  viewportWidth: number,
  viewportHeight: number,
  safeTop = 0,
  safeBottom = 0
): MorphGeometry {
  const p = clamp(rawProgress, -1, 1);
  const W = Math.max(320, viewportWidth);
  const H = Math.max(480, viewportHeight);

  // Anchor 1: 'dock' (floats cleanly right above the 64px navigation capsule with an 8px gap)
  const dockMarginX = 14;
  const navBarHeight = 64;
  const dockGap = 8;
  const dockBottomOffset = Math.max(16, safeBottom + 12);
  const dockHeight = 62;
  const dockTop = H - dockBottomOffset - navBarHeight - dockGap - dockHeight;
  const dockWidth = Math.min(440, W - dockMarginX * 2);
  const dockLeft = (W - dockWidth) / 2;

  // Anchor 2: 'hero' (compact top card parked neatly beneath ExpressiveHeader)
  const heroMarginX = 16;
  const heroHeight = 82;
  const heroTop = Math.max(66, safeTop + 58);
  const heroWidth = Math.min(480, W - heroMarginX * 2);
  const heroLeft = (W - heroWidth) / 2;

  if (p <= 0) {
    // Interpolate between 'dock' (-1) and 'fullscreen' (0)
    const t = clamp(1 + p, 0, 1); // 0 = dock, 1 = fullscreen
    const fullOpacity = clamp((t - 0.16) / 0.54, 0, 1);
    const dockBarOpacity = clamp(1 - t / 0.28, 0, 1);

    return {
      top: lerp(dockTop, 0, t),
      left: lerp(dockLeft, 0, t),
      width: lerp(dockWidth, W, t),
      height: lerp(dockHeight, H, t),
      borderRadius: lerp(26, 0, t),
      backdropOpacity: clamp(t * 1.15, 0, 1),
      dockBarOpacity,
      heroBarOpacity: 0,
      fullContentOpacity: fullOpacity,
      fullContentScale: lerp(0.92, 1, fullOpacity),
    };
  }

  // Interpolate between 'fullscreen' (0) and 'hero' (+1)
  const t = clamp(p, 0, 1); // 0 = fullscreen, 1 = hero
  const fullOpacity = clamp(1 - t / 0.45, 0, 1);
  const heroBarOpacity = clamp((t - 0.58) / 0.34, 0, 1);

  return {
    top: lerp(0, heroTop, t),
    left: lerp(0, heroLeft, t),
    width: lerp(W, heroWidth, t),
    height: lerp(H, heroHeight, t),
    borderRadius: lerp(0, 28, t),
    backdropOpacity: clamp(1 - t * 1.15, 0, 1),
    dockBarOpacity: 0,
    heroBarOpacity,
    fullContentOpacity: fullOpacity,
    fullContentScale: lerp(1, 0.9, t),
  };
}

/**
 * Decides which anchor ('dock' | 'fullscreen' | 'hero') to snap to after lifting the finger,
 * honoring both drag position and flick velocity.
 */
export function resolveMorphTarget(
  originSurface: Exclude<PlayerSurface, 'none'>,
  progress: number,
  velocityProgress: number // units of progress per second (+ toward hero, - toward dock)
): Exclude<PlayerSurface, 'none'> {
  const p = clamp(progress, -1, 1);
  const flick = 0.58;

  if (originSurface === 'dock') {
    // Effortless short pull or flick upward lifts compact dock bar right into fullscreen!
    if (velocityProgress >= flick || p >= -0.84) return 'fullscreen';
    return 'dock';
  }

  if (originSurface === 'hero') {
    // Effortless short pull or flick downward drops compact top card right into fullscreen!
    if (velocityProgress <= -flick || p <= 0.84) return 'fullscreen';
    return 'hero';
  }

  // originSurface === 'fullscreen'
  if (velocityProgress >= flick + 0.15 || p >= 0.2) return 'hero';
  if (velocityProgress <= -(flick + 0.15) || p <= -0.2) return 'dock';
  return 'fullscreen';
}
