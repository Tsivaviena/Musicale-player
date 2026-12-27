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
 * Silky Material 3 Expressive Zoom-Lens transition for main page navigation
 * (Accueil <-> Bibliothèque <-> Playlists <-> Paramètres).
 * Modeled directly after the fullscreen player's loved zoom/dezoom ribbon:
 * - Pure GPU-composited scale + opacity + subtle vertical breathing (zero rotateZ skew,
 *   zero borderRadius re-rasterization jank during multi-tab journeys).
 * - Focused page sits razor-sharp at scale 1, opacity 1, y 0.
 * - Neighboring & passing pages gracefully recede and emerge with organic depth.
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
  const dist = Math.min(1, Math.abs(paneIndex - tabProgress));
  // Quintic-like gentle ease curve for an ultra-fluid, unhurried lens transition
  const eased = dist * dist * (3 - 2 * dist);

  return {
    scale: Number((1 - eased * 0.115).toFixed(4)),
    opacity: Number((1 - eased * 0.62).toFixed(4)),
    y: Number((eased * 14).toFixed(2)) || 0,
    borderRadius: 0,
    rotateZ: 0,
  };
}
