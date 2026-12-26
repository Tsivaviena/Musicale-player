export interface PointerSample {
  y: number;
  time: number; // ms
}

export interface SheetDragDecision {
  dismiss: boolean;
  reason: 'velocity' | 'distance' | 'snap-back';
  velocityY: number; // px/s
}

export interface SheetVisualState {
  scale: number;
  borderRadius: number;
  backdropOpacity: number;
}

const DEFAULT_SAMPLE_WINDOW_MS = 110;

/**
 * Computes downward pointer velocity (px/s) from recent pointer samples.
 * Positive values indicate downward movement toward dismissal.
 */
export function computeVelocityY(
  samples: readonly PointerSample[],
  windowMs: number = DEFAULT_SAMPLE_WINDOW_MS
): number {
  if (samples.length < 2) return 0;

  const last = samples[samples.length - 1];
  let anchor = samples[0];

  for (let i = samples.length - 2; i >= 0; i--) {
    anchor = samples[i];
    if (last.time - anchor.time >= windowMs) {
      break;
    }
  }

  const dtSec = (last.time - anchor.time) / 1000;
  if (dtSec <= 0.004) return 0;

  return (last.y - anchor.y) / dtSec;
}

/**
 * Applies soft elastic resistance when pulling past the top edge (dy < 0).
 * Downward drags (dy >= 0) stay 1:1 with the finger for crisp tracking.
 */
export function rubberBandOffset(rawDeltaY: number, resistance: number = 0.14): number {
  if (rawDeltaY >= 0) return rawDeltaY;
  const abs = Math.abs(rawDeltaY);
  // Diminishing asymptotic curve so pulling up feels soft, never rigid.
  return -Math.min(54, (abs * resistance) / (1 + abs * 0.004));
}

/**
 * Axis-locking check for interactive vertical drag-to-dismiss.
 * Avoids stealing horizontal swipes or subtle taps.
 */
export function shouldStartSheetDrag(
  deltaX: number,
  deltaY: number,
  startedInScrollable: boolean,
  scrollTopAtStart: number,
  thresholdPx: number = 8
): 'undecided' | 'drag' | 'cancel' {
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);

  if (absX < thresholdPx && absY < thresholdPx) {
    return 'undecided';
  }

  // Horizontal gesture takes priority
  if (absX > absY * 0.85) {
    return 'cancel';
  }

  // Inside a scrollable pane (lyrics/queue), only allow dragging down when at the very top
  if (startedInScrollable) {
    if (scrollTopAtStart > 2 || deltaY <= 0) {
      return 'cancel';
    }
  }

  return deltaY > 0 ? 'drag' : 'cancel';
}

/**
 * Decides whether releasing the sheet minimizes it or snaps back open.
 * - Fast flick down (high velocityY) minimizes even over a short distance.
 * - Slow deliberate drag minimizes once past ~24% of viewport height (capped at 190px).
 */
export function shouldDismissSheet(
  offsetY: number,
  velocityY: number,
  viewportHeight: number
): SheetDragDecision {
  const safeHeight = Math.max(320, viewportHeight);
  const distanceThreshold = Math.min(190, safeHeight * 0.24);
  const flickVelocityThreshold = 520; // px/s

  // Fast upward reversal always cancels dismiss
  if (velocityY < -420) {
    return { dismiss: false, reason: 'snap-back', velocityY };
  }

  if (velocityY >= flickVelocityThreshold && offsetY >= 24) {
    return { dismiss: true, reason: 'velocity', velocityY };
  }

  if (offsetY >= distanceThreshold) {
    return { dismiss: true, reason: 'distance', velocityY };
  }

  return { dismiss: false, reason: 'snap-back', velocityY };
}

/**
 * Maps current vertical drag offset to continuous Material 3 card visuals.
 */
export function computeSheetVisuals(
  offsetY: number,
  viewportHeight: number
): SheetVisualState {
  const safeHeight = Math.max(360, viewportHeight);
  const abs = Math.abs(offsetY);
  const progress = Math.min(1, abs / (safeHeight * 0.72));

  return {
    scale: Number((1 - progress * 0.14).toFixed(4)),
    borderRadius: Math.round(Math.min(34, abs * 0.28)),
    backdropOpacity: Number(Math.max(0, 1 - Math.min(1, abs / (safeHeight * 0.5))).toFixed(4)),
  };
}

export interface BidirectionalSheetDecision {
  dismiss: boolean;
  target: 'dock' | 'hero' | null;
  reason: 'velocity' | 'distance' | 'snap-back';
  velocityY: number;
}

/**
 * Decides whether releasing NowPlayingSheet minimizes down to the floating dock ('dock')
 * or glides upward into the top Home Hero card ('hero').
 */
export function shouldDismissSheetBidirectional(
  offsetY: number,
  velocityY: number,
  viewportHeight: number
): BidirectionalSheetDecision {
  const safeHeight = Math.max(320, viewportHeight);
  const distanceThreshold = Math.min(165, safeHeight * 0.21);
  const flickThreshold = 520;

  if (offsetY > 24 && (velocityY >= flickThreshold || offsetY >= distanceThreshold)) {
    return {
      dismiss: true,
      target: 'dock',
      reason: velocityY >= flickThreshold ? 'velocity' : 'distance',
      velocityY,
    };
  }

  if (offsetY < -24 && (velocityY <= -flickThreshold || offsetY <= -distanceThreshold)) {
    return {
      dismiss: true,
      target: 'hero',
      reason: velocityY <= -flickThreshold ? 'velocity' : 'distance',
      velocityY,
    };
  }

  return { dismiss: false, target: null, reason: 'snap-back', velocityY };
}

