import { memo } from 'react';

interface AppLogoMarkProps {
  className?: string;
}

/**
 * Clean, minimal geometric music-player mark matching /public/icon.svg:
 * balanced rounded play triangle paired with two calm acoustic bars.
 */
export const AppLogoMark = memo(function AppLogoMark({ className = 'h-4 w-4' }: AppLogoMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2.25" y="10.2" width="1.9" height="3.6" rx="0.95" fill="currentColor" opacity="0.5" />
      <rect x="5.4" y="7.8" width="2.1" height="8.4" rx="1.05" fill="currentColor" opacity="0.88" />
      <path
        d="M9.6 6.2C9.6 4.9 11.02 4.1 12.14 4.78L20.5 9.86C21.56 10.5 21.56 12.04 20.5 12.68L12.14 17.76C11.02 18.44 9.6 17.64 9.6 16.34V6.2Z"
        fill="currentColor"
      />
    </svg>
  );
});
