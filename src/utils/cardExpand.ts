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
 * Expressive Material 3 asymmetric Vertical/Spatial Portal Deck motion for switching pages
 * (Accueil <-> Bibliothèque <-> Playlists <-> Paramètres).
 * - Outgoing pane (left): lifts upward, recedes deeper, rounds cleanly like a stacked card.
 * - Incoming pane (right): rises gracefully from below into sharp full-bleed focus.
 * - At rest (dist = 0): flat, zero transform overhead, razor-crisp edges.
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

  // Asymmetric vertical lift/rise choreography: outgoing lifts (-26px), incoming rises (+38px)
  const y = rawDelta >= 0 ? eased * 38 * clampedDir : eased * 26 * clampedDir;
  const scale = rawDelta >= 0 ? 1 - eased * 0.095 : 1 - eased * 0.12;
  const opacity = rawDelta >= 0 ? 1 - eased * 0.56 : 1 - eased * 0.65;
  const rotateZ = clampedDir * eased * (rawDelta >= 0 ? 1.15 : 1.35);

  return {
    scale: Number(scale.toFixed(4)),
    opacity: Number(opacity.toFixed(4)),
    y: Number(y.toFixed(2)) || 0,
    borderRadius: Number((eased * 34).toFixed(1)),
    rotateZ: Number(rotateZ.toFixed(3)) || 0,
  };
}
