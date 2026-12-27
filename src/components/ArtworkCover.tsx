import { memo, useState } from 'react';
import { Disc3 } from 'lucide-react';

interface ArtworkCoverProps {
  src: string | null;
  alt: string;
  fallbackHue?: number;
  className?: string;
  roundedClass?: string;
  priority?: boolean;
}

export const ArtworkCover = memo(function ArtworkCover({
  src,
  alt,
  fallbackHue = 210,
  className = '',
  roundedClass = 'rounded-xl',
  priority = false,
}: ArtworkCoverProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;
  const hueA = Math.abs(Math.round(fallbackHue)) % 360;
  const hueB = (hueA + 42) % 360;
  const hueC = (hueA + 312) % 360;
  const monogram = (alt || 'M')
    .replace(/[^a-zA-ZÀ-ÿ0-9 ]/g, '')
    .trim()
    .slice(0, 1)
    .toUpperCase();

  return (
    <div
      className={`relative overflow-hidden select-none shrink-0 bg-[var(--bg-surface-muted)] ${roundedClass} ${className}`}
      style={
        !showImage
          ? {
              background: `radial-gradient(120% 100% at 15% 15%, hsl(${hueB} 46% 74%) 0%, transparent 62%), radial-gradient(95% 95% at 88% 88%, hsl(${hueC} 38% 42%) 0%, transparent 68%), linear-gradient(145deg, hsl(${hueA} 32% 58%), hsl(${hueB} 28% 30%))`,
            }
          : undefined
      }
    >
      {showImage ? (
        <img
          src={src ?? ''}
          alt={alt}
          draggable={false}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover pointer-events-none"
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center text-white/90">
          <div
            aria-hidden="true"
            className="absolute inset-[14%] rounded-full border border-white/18 pointer-events-none"
          />
          {monogram && monogram.length === 1 ? (
            <span className="font-display font-semibold tracking-tight text-white/92 text-[clamp(1rem,30%,2.4rem)] leading-none drop-shadow-sm">
              {monogram}
            </span>
          ) : (
            <Disc3 className="h-1/3 w-1/3 max-h-12 max-w-12 stroke-[1.5]" aria-hidden="true" />
          )}
        </div>
      )}
    </div>
  );
});
