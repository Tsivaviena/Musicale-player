import type { NavTab } from '../types/music';
import type { PlayerSurface } from './dockMotion';

export interface CardOriginRect {
  top: number;
  left: number;
  width: number;
  height: number;
  radius: number;
}

/**
 * Pure visibility check for the compact top popup player ('hero').
 * Visible across Accueil, Bibliothèque, and Playlists — hidden exclusively on Paramètres.
 */
export function shouldShowHeroPopup(surface: PlayerSurface, activeTab: NavTab): boolean {
  return surface === 'hero' && activeTab !== 'settings';
}

/**
 * Computes the CSS clip-path inset matching a card's exact bounding box on screen,
 * so the expanding page emerges straight from inside the tapped card without stretching text.
 */
export function computeContainerClipInset(
  origin: CardOriginRect,
  viewportW: number,
  viewportH: number
): string {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);

  const top = Math.max(0, Math.min(safeH - 1, origin.top));
  const left = Math.max(0, Math.min(safeW - 1, origin.left));
  const right = Math.max(0, Math.min(safeW - 1, safeW - (origin.left + origin.width)));
  const bottom = Math.max(0, Math.min(safeH - 1, safeH - (origin.top + origin.height)));
  const radius = Math.max(0, Math.round(origin.radius));

  return `inset(${top.toFixed(1)}px ${right.toFixed(1)}px ${bottom.toFixed(1)}px ${left.toFixed(1)}px round ${radius}px)`;
}

/**
 * Full-screen open clip-path state matching the expanded Material 3 Container Transform.
 */
export const FULLSCREEN_CLIP_INSET = 'inset(0px 0px 0px 0px round 0px)';

/**
 * Expressive Material 3 spatial deck choreography for gliding between pages
 * (Accueil <-> Bibliothèque <-> Playlists <-> Paramètres).
 * At rest (dist = 0): flat, crisp full-bleed viewport.
 * Mid-transition: gentle recession, rounded card corners, slight directional tilt.
 */
export function computeExpressivePageMotion(
  tabProgress: number,
  paneIndex: number
): {
  scale: number;
  opacity: number;
  y: number;
  borderRadius: number;
  rotateZ: number;
} {
  const rawDelta = paneIndex - tabProgress;
  const dist = Math.min(1, Math.abs(rawDelta));
  const eased = dist * dist * (3 - 2 * dist);
  const clampedDir = Math.max(-1, Math.min(1, rawDelta));

  return {
    scale: Number((1 - eased * 0.088).toFixed(4)),
    opacity: Number((1 - eased * 0.54).toFixed(4)),
    y: Number((eased * 14).toFixed(2)),
    borderRadius: Number((eased * 28).toFixed(1)),
    rotateZ: Number((clampedDir * eased * 0.85).toFixed(3)) || 0,
  };
}
