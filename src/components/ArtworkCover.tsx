import { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface ArtworkCoverProps {
  src: string | null;
  alt: string;
  fallbackHue?: number;
  className?: string;
  roundedClass?: string;
  priority?: boolean;
}

export function ArtworkCover({
  src,
  alt,
  fallbackHue = 210,
  className = '',
  roundedClass = 'rounded-xl',
  priority = false,
}: ArtworkCoverProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={`relative overflow-hidden select-none shrink-0 bg-[var(--bg-surface-muted)] ${roundedClass} ${className}`}
      style={
        !showImage
          ? {
              background: `linear-gradient(145deg, hsl(${fallbackHue} 10% 78%), hsl(${(fallbackHue + 28) % 360} 8% 54%))`,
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
          onError={() => setFailed(true)}
          className="h-full w-full object-cover pointer-events-none transition-transform duration-500 ease-out"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-white/75">
          <Disc3 className="h-1/3 w-1/3 max-h-14 max-w-14 stroke-[1.4]" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
