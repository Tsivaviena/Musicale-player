import { memo, useEffect, useRef } from 'react';
import { audioEngine } from '../utils/audioEngine';

interface RhythmVisualizerProps {
  isPlaying: boolean;
  trackId: string;
  bpm?: number;
  barCount?: number;
  className?: string;
}

/**
 * Ultra-lightweight 60fps monochrome rhythm visualizer for NowPlayingSheet.
 * Updates DOM bar transforms directly inside requestAnimationFrame so it delivers
 * HyperOS / Apple Music fluidity with zero React re-renders per frame.
 */
export const RhythmVisualizer = memo(function RhythmVisualizer({
  isPlaying,
  trackId,
  bpm = 96,
  barCount = 28,
  className = '',
}: RhythmVisualizerProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const glowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const phases = Array.from({ length: barCount }, (_, i) => i * 0.54);
    const smoothed = new Float32Array(barCount).fill(0.14);

    // Deterministic gentle seed per track so each song carries its own visual signature
    let seed = 0;
    for (let i = 0; i < trackId.length; i++) {
      seed = (seed * 31 + trackId.charCodeAt(i)) | 0;
    }
    const trackPhase = ((Math.abs(seed) % 360) / 360) * Math.PI * 2;
    const bps = Math.max(1.0, bpm / 60);

    const frame = (nowMs: number) => {
      const t = nowMs / 1000;
      const metrics = isPlaying ? audioEngine.getMetrics() : null;
      const beatPulse = metrics ? metrics.beatPulse : 0;

      for (let i = 0; i < barCount; i++) {
        const el = barRefs.current[i];
        if (!el) continue;

        let target = 0.14;
        if (isPlaying && metrics) {
          const norm = i / Math.max(1, barCount - 1);
          const centerEnv = 1 - Math.pow(Math.abs(norm - 0.5) * 1.9, 1.55) * 0.56;
          const mIdx = Math.min(
            metrics.bars.length - 1,
            Math.floor(norm * metrics.bars.length)
          );
          const spec = metrics.bars[mIdx] ?? 0.2;
          const waveA = 0.5 + 0.5 * Math.sin(t * bps * Math.PI * 1.8 + phases[i] + trackPhase);
          const waveB = 0.5 + 0.5 * Math.cos(t * 4.2 - i * 0.48 + trackPhase * 0.5);
          target = Math.max(
            0.14,
            Math.min(1, (spec * 0.58 + waveA * 0.24 + waveB * 0.18 + beatPulse * 0.16) * centerEnv)
          );
        } else {
          // Subtle quiet breathing idle signature
          const norm = i / Math.max(1, barCount - 1);
          const centerEnv = 1 - Math.abs(norm - 0.5) * 0.85;
          target = 0.12 + 0.05 * centerEnv * (0.5 + 0.5 * Math.sin(t * 1.1 + phases[i]));
        }

        const k = isPlaying ? 0.28 : 0.1;
        smoothed[i] += (target - smoothed[i]) * k;
        const val = smoothed[i];

        el.style.transform = `scaleY(${val.toFixed(3)})`;
        el.style.opacity = (isPlaying ? 0.34 + val * 0.62 : 0.22).toFixed(2);
      }

      if (glowRef.current) {
        const gScale = isPlaying ? 0.92 + beatPulse * 0.16 : 0.86;
        const gOpacity = isPlaying ? 0.28 + beatPulse * 0.35 : 0.1;
        glowRef.current.style.transform = `scale(${gScale.toFixed(3)})`;
        glowRef.current.style.opacity = gOpacity.toFixed(2);
      }

      if (isPlaying) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, trackId, bpm, barCount]);

  return (
    <div
      className={`relative h-9 w-full flex items-center justify-center px-2 ${className}`}
      aria-hidden="true"
      data-testid="rhythm-visualizer"
    >
      <div
        ref={glowRef}
        className="pointer-events-none absolute inset-x-10 inset-y-1 rounded-full bg-[var(--text-primary)]/10 transition-opacity duration-300"
        style={{ transform: 'scale(0.9)', opacity: isPlaying ? 0.3 : 0.1 }}
      />
      <div className="relative z-10 flex items-center justify-between w-full max-w-[290px] h-7 gap-[3px]">
        {Array.from({ length: barCount }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            className="flex-1 h-full rounded-full bg-[var(--text-primary)] origin-center will-change-transform"
            style={{ transform: 'scaleY(0.14)', opacity: 0.24 }}
          />
        ))}
      </div>
    </div>
  );
});
