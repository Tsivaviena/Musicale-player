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
 * Silky, unhurried spatial spring for multi-tab journeys (e.g. Accueil <-> Paramètres)
 * modeled after the player's fluid zoom/dezoom glide — zero abruptness, zero harsh bounce.
 */
export const M3_SPRING_TAB_JOURNEY = {
  type: 'spring' as const,
  stiffness: 190,
  damping: 26,
  mass: 0.98,
};

/**
 * Expressive depth spring for the fullscreen player's 3-pane ribbon
 * (Lecture <-> Paroles <-> Liste) and adjacent main tab glides.
 */
export const M3_SPRING_PANE_ZOOM = {
  type: 'spring' as const,
  stiffness: 290,
  damping: 30,
  mass: 0.82,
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
 * Computes smooth GPU-composited scale, opacity & subtle vertical breathing for each pane
 * in the 4-tab swipe ribbon so adjacent and far jumps feel spatial with real depth.
 */
export function computePaneParallax(
  tabProgress: number,
  paneIndex: number
): { scale: number; opacity: number; y: number } {
  const dist = Math.min(1, Math.abs(tabProgress - paneIndex));
  return {
    scale: Number((1 - dist * 0.075).toFixed(4)),
    opacity: Number((1 - dist * 0.38).toFixed(4)),
    y: Number((dist * 16).toFixed(2)),
  };
}

/**
 * Computes expressive zoom/dezoom depth for the fullscreen player's horizontal ribbon
 * (0 = Lecture, 1 = Paroles, 2 = File).
 */
export function computePlayerPaneTransform(
  paneProgress: number,
  paneIndex: number
): { scale: number; opacity: number; y: number } {
  const dist = Math.min(1, Math.abs(paneProgress - paneIndex));
  // Smooth ease curve so focus rises sharply at the center and recedes gracefully
  const eased = dist * dist * (3 - 2 * dist);
  return {
    scale: Number((1 - eased * 0.12).toFixed(4)),
    opacity: Number((1 - eased * 0.64).toFixed(4)),
    y: Number((eased * 14).toFixed(2)),
  };
}

/**
 * Resolves snap target (0 = Lecture, 1 = Paroles, 2 = File) after horizontal swipe release.
 */
export function resolvePlayerPaneTarget(
  currentProgress: number,
  velocity: number
): 0 | 1 | 2 {
  let target = Math.round(currentProgress);
  if (velocity > 0.68) target = Math.floor(currentProgress) + 1;
  else if (velocity < -0.68) target = Math.ceil(currentProgress) - 1;
  return Math.max(0, Math.min(2, target)) as 0 | 1 | 2;
}

/**
 * Computes continuous 60fps GPU-only transform values for the Material 3 Expressive
 * card stage from each card's normalized distance to the focal slot.
 */
export function computeCarouselCardMotion(normalizedOffset: number): {
  scale: number;
  translateY: number;
  rotateZ: number;
  opacity: number;
  artworkShiftX: number;
} {
  const clamped = Math.max(-1.8, Math.min(1.8, normalizedOffset));
  const abs = Math.min(1, Math.abs(clamped));
  const smooth = abs * abs * (3 - 2 * abs);
  return {
    scale: Number((1 - smooth * 0.085).toFixed(4)),
    translateY: Number((smooth * 10).toFixed(2)),
    rotateZ: Number((clamped * 1.15).toFixed(3)) || 0,
    opacity: Number((1 - smooth * 0.24).toFixed(4)),
    artworkShiftX: Number((-clamped * 16).toFixed(2)) || 0,
  };
}

export interface PixelCarouselSlot {
  left: number;
  width: number;
  borderRadius: number;
  labelOpacity: number;
  isFocal: boolean;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure weight function producing the Material 3 Multi-Browse Pixel Wallpaper cadence:
 *   left neighbor (Small sliver) -> focal (Large) -> right neighbor (Medium) -> far right (Small sliver)
 */
function rawPixelWeight(d: number, endMirror: number): number {
  // Blend smoothly from left-heavy ([L, M, S]) toward right-heavy ([S, M, L]) at the very end
  const signedD = d * (1 - 2 * endMirror);
  if (signedD <= -1.95 || signedD >= 2.95) return 0;
  if (signedD < -1) return 0.16 * smoothstep(-1.95, -1, signedD);
  if (signedD < 0) return 0.16 + 0.36 * smoothstep(-1, 0, signedD);
  if (signedD < 1) return 0.52 - 0.25 * smoothstep(0, 1, signedD);
  if (signedD < 2) return 0.27 - 0.16 * smoothstep(1, 2, signedD);
  return 0.11 * (1 - smoothstep(2, 2.95, signedD));
}

/**
 * Computes exact 60fps geometry for every card in the Pixel Multi-Browse Carousel.
 * Total visible card widths + inter-card gaps ALWAYS fill containerWidth cleanly,
 * with smooth pill-capsule corner morphing for narrow slivers.
 */
export function computePixelCarouselLayout(
  itemCount: number,
  containerWidth: number,
  progress: number,
  gap: number = 10
): PixelCarouselSlot[] {
  if (itemCount <= 0 || containerWidth <= 0) return [];
  if (itemCount === 1) {
    return [
      {
        left: 0,
        width: containerWidth,
        borderRadius: 30,
        labelOpacity: 1,
        isFocal: true,
      },
    ];
  }

  const maxP = itemCount - 1;
  const clampedP = Math.max(0, Math.min(maxP, progress));
  // Smoothly mirror only on the final step so both start and end read as balanced triads
  const endMirror = maxP >= 2 ? smoothstep(maxP - 1.15, maxP, clampedP) : smoothstep(0, 1, clampedP);

  const weights: number[] = [];
  let weightSum = 0;
  let maxWeight = 0;
  let focalIdx = 0;

  for (let i = 0; i < itemCount; i++) {
    const w = rawPixelWeight(i - clampedP, endMirror);
    weights.push(w);
    weightSum += w;
    if (w > maxWeight) {
      maxWeight = w;
      focalIdx = i;
    }
  }

  const visibleCount = weights.filter((w) => w > 0.008).length;
  const totalGap = Math.max(0, visibleCount - 1) * gap;
  const available = Math.max(120, containerWidth - totalGap);
  const safeSum = Math.max(0.0001, weightSum);

  // Place cards contiguously from left=0; hidden cards collapse cleanly at outer edges
  const rawWidths = weights.map((w) => (w > 0.008 ? (w / safeSum) * available : 0));

  let cursor = 0;
  const slots: PixelCarouselSlot[] = [];
  let seenVisible = 0;

  for (let i = 0; i < itemCount; i++) {
    const w = rawWidths[i];
    if (w <= 0) {
      const sideLeft = i < focalIdx ? -gap : containerWidth + gap;
      slots.push({
        left: sideLeft,
        width: 0,
        borderRadius: 0,
        labelOpacity: 0,
        isFocal: false,
      });
      continue;
    }
    const left = cursor;
    cursor += w + (seenVisible < visibleCount - 1 ? gap : 0);
    seenVisible++;

    const borderRadius = Math.min(30, w * 0.5);
    const labelOpacity = Number(Math.max(0, Math.min(1, (w - 118) / 48)).toFixed(3));
    slots.push({
      left: Number(left.toFixed(2)),
      width: Number(w.toFixed(2)),
      borderRadius: Number(borderRadius.toFixed(2)),
      labelOpacity,
      isFocal: i === focalIdx,
    });
  }

  return slots;
}

/**
 * Resolves the snap target index after releasing a drag/flick on the Pixel Multi-Browse Carousel.
 */
export function resolvePixelCarouselTarget(
  currentProgress: number,
  velocity: number,
  itemCount: number
): number {
  const maxIdx = Math.max(0, itemCount - 1);
  let target = Math.round(currentProgress);
  if (velocity > 0.65) target = Math.floor(currentProgress) + 1;
  else if (velocity < -0.65) target = Math.ceil(currentProgress) - 1;
  return Math.max(0, Math.min(maxIdx, target));
}
