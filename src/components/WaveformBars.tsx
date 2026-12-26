const BAR_DURATIONS = [0.78, 0.62, 0.91, 0.7, 0.84, 0.66];
const BAR_DELAYS = [-0.12, -0.44, -0.26, -0.58, -0.05, -0.35];

interface WaveformBarsProps {
  bars?: number[];
  count?: number;
  isPlaying: boolean;
  className?: string;
  barClassName?: string;
}

export function WaveformBars({
  bars = [],
  count = 4,
  isPlaying,
  className = 'h-4 gap-[2.5px]',
  barClassName = 'bg-current',
}: WaveformBarsProps) {
  const step = Math.max(1, Math.floor(Math.max(1, bars.length) / count));

  return (
    <div
      className={`flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, idx) => {
        const rawVal = bars[Math.min(Math.max(0, bars.length - 1), idx * step)] ?? 0.45;
        const clamped = Math.max(0.22, Math.min(1, rawVal));
        const duration = BAR_DURATIONS[idx % BAR_DURATIONS.length];
        const delay = BAR_DELAYS[idx % BAR_DELAYS.length];

        return (
          <span
            key={idx}
            className={`w-[2.5px] h-full rounded-full origin-center ${
              isPlaying ? 'tucana-eq-bar' : 'transition-transform duration-300 ease-out'
            } ${barClassName}`}
            style={
              isPlaying
                ? {
                    animationDuration: `${duration}s`,
                    animationDelay: `${delay}s`,
                    opacity: 0.62 + clamped * 0.36,
                  }
                : {
                    transform: 'scaleY(0.22)',
                    opacity: 0.34,
                  }
            }
          />
        );
      })}
    </div>
  );
}
