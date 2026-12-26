import { memo, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { audioEngine } from '../utils/audioEngine';

interface WavySeekbarProps {
  trackId: string;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  onSeek: (time: number) => void;
  onElapsedEl?: (el: HTMLSpanElement | null) => void;
}

const WAVE_PATH =
  'M 0 9 Q 6 2 12 9 T 24 9 T 36 9 T 48 9 T 60 9 T 72 9 T 84 9 T 96 9 T 108 9 T 120 9 T 132 9 T 144 9 T 156 9 T 168 9 T 180 9 T 192 9 T 204 9 T 216 9 T 228 9 T 240 9 T 252 9 T 264 9 T 276 9 T 288 9 T 300 9 T 312 9 T 324 9 T 336 9 T 348 9 T 360 9 T 372 9 T 384 9 T 396 9 T 408 9';

/**
 * Signature Material 3 Expressive wavy seekbar (Android 16 style):
 * - Smoothly ripples along playback progress while playing (pure GPU translateX).
 * - Calmly flattens into a straight hairline when paused.
 * - Direct 60fps DOM updates keep React re-renders at zero during playback!
 */
export const WavySeekbar = memo(function WavySeekbar({
  trackId,
  duration,
  currentTime,
  isPlaying,
  onSeek,
  onElapsedEl,
}: WavySeekbarProps) {
  const fillWrapRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const rangeRef = useRef<HTMLInputElement | null>(null);
  const safeDur = Math.max(1, duration);
  const initialPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  useEffect(() => {
    const apply = (t: number, d: number) => {
      const dur = Math.max(1, d);
      const pct = Math.max(0, Math.min(100, (t / dur) * 100));
      if (fillWrapRef.current) fillWrapRef.current.style.width = `${pct.toFixed(2)}%`;
      if (thumbRef.current) thumbRef.current.style.left = `${pct.toFixed(2)}%`;
      if (rangeRef.current && document.activeElement !== rangeRef.current) {
        rangeRef.current.value = String(Math.min(dur, t));
      }
      if (onElapsedEl) {
        // Handled by parent if provided via ref callback
      }
    };

    if (!isPlaying) {
      apply(currentTime, duration);
      return;
    }

    let rafId = 0;
    const tick = () => {
      const snap = audioEngine.getPlaybackSnapshot();
      apply(snap.currentTime, snap.duration > 0 ? snap.duration : duration);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [trackId, duration, currentTime, isPlaying, onElapsedEl]);

  return (
    <div className="relative h-7 flex items-center select-none" data-no-sheet-drag="true">
      {/* Unplayed calm track */}
      <div className="absolute inset-x-0 h-[3.5px] rounded-full bg-[var(--border-strong)]/55" />

      {/* Played track: wavy living SVG when playing, calm straight bar when paused */}
      <div
        ref={fillWrapRef}
        className="absolute left-0 h-[18px] overflow-hidden pointer-events-none flex items-center"
        style={{ width: `${initialPct.toFixed(2)}%` }}
      >
        {isPlaying ? (
          <svg
            viewBox="0 0 408 18"
            preserveAspectRatio="none"
            className="w-[408px] min-w-[408px] h-[18px] shrink-0 text-[var(--text-primary)] m3-wave-track"
            aria-hidden="true"
          >
            <path
              d={WAVE_PATH}
              fill="none"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <div className="w-full h-[3.5px] rounded-full bg-[var(--text-primary)]" />
        )}
      </div>

      {/* Expressive tall vertical pill scrubber thumb (Material 3 Expressive signature!) */}
      <motion.div
        ref={thumbRef}
        aria-hidden="true"
        animate={{
          scaleY: isPlaying ? 1 : 0.72,
          scaleX: isPlaying ? 1 : 1.15,
        }}
        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[5px] h-[18px] rounded-full bg-[var(--text-primary)] shadow-xs"
        style={{ left: `${initialPct.toFixed(2)}%` }}
      />

      {/* Native accessible range slider invisible hit layer */}
      <input
        ref={rangeRef}
        type="range"
        min={0}
        max={safeDur}
        step={0.1}
        defaultValue={currentTime}
        aria-label="Position de lecture"
        onChange={(e) => {
          const val = Number(e.target.value);
          const pct = Math.max(0, Math.min(100, (val / safeDur) * 100));
          if (fillWrapRef.current) fillWrapRef.current.style.width = `${pct.toFixed(2)}%`;
          if (thumbRef.current) thumbRef.current.style.left = `${pct.toFixed(2)}%`;
          onSeek(val);
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
});
