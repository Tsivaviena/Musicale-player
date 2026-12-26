/**
 * Material 3 Expressive Motion & Spring Token System
 * Calibrated for tactile, lively, overshoot-rich GPU-composited animations
 * inspired by Android 16 Material 3 Expressive & Pixel UI.
 */

export const M3_SPRING_FAST = {
  type: 'spring' as const,
  stiffness: 620,
  damping: 26,
  mass: 0.52,
};

export const M3_SPRING_BOUNCY = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 19,
  mass: 0.62,
};

export const M3_SPRING_SPATIAL = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
  mass: 0.7,
};

export const M3_SPRING_DETENT = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 32,
  mass: 0.58,
};

/**
 * Computes subtle Material 3 Expressive horizontal tilt (deg) for the floating dock
 * when jumping from one tab to another.
 */
export function computeDockLeanAngle(fromIndex: number, toIndex: number): number {
  const delta = toIndex - fromIndex;
  if (delta === 0) return 0;
  return Math.max(-1.8, Math.min(1.8, delta * 0.65));
}

/**
 * Computes smooth GPU-composited scale & opacity for each pane in the 4-tab swipe ribbon
 * so dragging left/right feels spatial with real depth.
 */
export function computePaneParallax(
  tabProgress: number,
  paneIndex: number
): { scale: number; opacity: number } {
  const dist = Math.min(1, Math.abs(tabProgress - paneIndex));
  return {
    scale: 1 - dist * 0.045,
    opacity: 1 - dist * 0.28,
  };
}
