interface WaveformBarsProps {
  bars: number[];
  count?: number;
  isPlaying: boolean;
  className?: string;
  barClassName?: string;
}

export function WaveformBars({
  bars,
  count = 5,
  isPlaying,
  className = 'h-4 gap-[2.5px]',
  barClassName = 'bg-current',
}: WaveformBarsProps) {
  const step = Math.max(1, Math.floor(bars.length / count));
  const sampled = Array.from({ length: count }, (_, idx) => {
    const val = bars[Math.min(bars.length - 1, idx * step)] ?? 0.12;
    return isPlaying ? Math.max(0.18, Math.min(1, val)) : 0.18;
  });

  return (
    <div
      className={`flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {sampled.map((level, i) => (
        <span
          key={i}
          className={`w-[2.5px] h-full rounded-full origin-center transition-transform duration-150 ease-out ${barClassName}`}
          style={{
            transform: `scaleY(${level.toFixed(3)})`,
            opacity: isPlaying ? 0.55 + level * 0.45 : 0.35,
          }}
        />
      ))}
    </div>
  );
}
