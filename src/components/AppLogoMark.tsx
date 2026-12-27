import { memo, useId } from 'react';

interface AppLogoMarkProps {
  className?: string;
}

/**
 * Colorful, clean Material 3 Expressive music player logo matching /public/icon.svg:
 * cobalt-iris tonal squircle with warm coral glow, delicate vinyl ring,
 * mint & coral acoustic bars, and crisp white rounded play triangle.
 */
export const AppLogoMark = memo(function AppLogoMark({
  className = 'h-7 w-7',
}: AppLogoMarkProps) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, '');
  const bgId = `m3-bg-${uid}`;
  const warmId = `m3-warm-${uid}`;
  const skyId = `m3-sky-${uid}`;
  const coralId = `m3-coral-${uid}`;
  const mintId = `m3-mint-${uid}`;

  return (
    <svg
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="48" y1="36" x2="464" y2="476" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4C6EF5" />
          <stop offset="56%" stopColor="#6741D9" />
          <stop offset="100%" stopColor="#AE3EC9" />
        </linearGradient>
        <radialGradient id={warmId} cx="80%" cy="84%" r="62%">
          <stop offset="0%" stopColor="#FF8787" stopOpacity="0.72" />
          <stop offset="55%" stopColor="#FF8787" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FF8787" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={skyId} cx="18%" cy="14%" r="54%">
          <stop offset="0%" stopColor="#74C0FC" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#74C0FC" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={coralId} x1="158" y1="184" x2="158" y2="328" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD8A8" />
          <stop offset="100%" stopColor="#FF8787" />
        </linearGradient>
        <linearGradient id={mintId} x1="106" y1="218" x2="106" y2="294" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#96F2D7" />
          <stop offset="100%" stopColor="#38D9A9" />
        </linearGradient>
      </defs>

      <rect width="512" height="512" rx="136" fill={`url(#${bgId})`} />
      <rect width="512" height="512" rx="136" fill={`url(#${warmId})`} />
      <rect width="512" height="512" rx="136" fill={`url(#${skyId})`} />

      <circle cx="256" cy="256" r="186" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="18" />

      <rect x="92" y="218" width="28" height="76" rx="14" fill={`url(#${mintId})`} />
      <rect x="142" y="182" width="32" height="148" rx="16" fill={`url(#${coralId})`} />
      <path
        d="M206 168C206 147.8 228.2 135.4 245.5 145.9L384.6 233.9C401 244.1 401 267.9 384.6 278.1L245.5 366.1C228.2 376.6 206 364.2 206 344V168Z"
        fill="#FFFFFF"
      />
    </svg>
  );
});
