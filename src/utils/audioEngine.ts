import type { AudioMetrics, AudioProfile, Track } from '../types/music';
import { computeEnergyEnvelopeFromBuffer } from './lyricsEngine';

const PROFILE_GAINS: Record<AudioProfile, { bass: number; mid: number; treble: number }> = {
  studio: { bass: 0, mid: 0, treble: 0 },
  warm: { bass: 3.5, mid: 0.8, treble: -1.8 },
  clear: { bass: -0.8, mid: 1.8, treble: 3.2 },
  bass: { bass: 5.5, mid: -0.5, treble: 0.8 },
  night: { bass: 2.2, mid: -1.2, treble: -2.4 },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Dual-mode audio engine:
 * - Plays real user-imported audio files (MP3, FLAC, WAV, M4A, OGG) through Web Audio EQ + Analyser.
 * - Synthesizes warm, musical ambient chords & soft beat pulses for bundled demo tracks
 *   so rhythm-synced lyrics, waveforms, and Dynamic Island respond to real audio frequencies.
 */
class TucanaAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private trebleFilter: BiquadFilterNode | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  private currentTrack: Track | null = null;
  private isPlaying = false;
  private isLocalMode = false;
  private synthTime = 0;
  private lastTickMs = 0;
  private synthStepIndex = 0;
  private synthScheduler: number | null = null;
  private activeProfile: AudioProfile = 'studio';
  private playbackRate = 1;
  private volume = 0.78;
  private smoothedBeat = 0;
  private isDirectAudio = false;
  private onEndedCallback: (() => void) | null = null;
  private onPlayStateChangeCallback:
    | ((playing: boolean, reason: 'external-pause' | 'external-play' | 'error') => void)
    | null = null;
  private visibilityBound = false;
  private internalPausing = false;
  private crossfadeEnabled = true;
  private transitionMultiplier = 1;
  private fadeIntervalId: number | null = null;
  private fadeResolve: (() => void) | null = null;
  private pauseTimeoutId: number | null = null;
  private tailFadeStartedForTrackId: string | null = null;

  private shouldUseDirectElement(url?: string): boolean {
    if (typeof window === 'undefined') return false;
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    const isNative = Boolean(cap?.isNativePlatform?.());
    if (!url) return isNative;
    return (
      isNative ||
      url.includes('_capacitor_file_') ||
      url.includes('_capacitor_content_') ||
      url.startsWith('content://') ||
      url.startsWith('file://')
    );
  }

  private bindVisibilityResume() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      const isHidden = document.visibilityState === 'hidden';
      if (this.isPlaying && !this.tailFadeStartedForTrackId) {
        // Never leave a fade-in stuck mid-ramp when switching away or returning
        this.cancelFade();
        this.transitionMultiplier = 1;
        this.applyEffectiveVolume();
      }
      if (!isHidden && this.isPlaying) {
        if (this.isLocalMode && this.audioEl && this.audioEl.paused) {
          void this.audioEl.play().catch(() => {});
        } else if (!this.isDirectAudio && this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
      }
    });
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    this.bindVisibilityResume();
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.setAttribute('playsinline', '');
      this.audioEl.addEventListener('ended', () => {
        if (this.isLocalMode) {
          this.lastTickMs = 0;
          if (this.onEndedCallback) {
            this.onEndedCallback();
          }
        }
      });
      this.audioEl.addEventListener('pause', () => {
        if (!this.isLocalMode || this.internalPausing) return;
        // Ignore end-of-track pause (handled by 'ended')
        if (this.audioEl?.ended) return;
        if (this.isPlaying) {
          this.isPlaying = false;
          this.lastTickMs = 0;
          this.cancelFade();
          this.onPlayStateChangeCallback?.(false, 'external-pause');
        }
      });
      this.audioEl.addEventListener('play', () => {
        if (!this.isLocalMode || this.internalPausing) return;
        if (!this.isPlaying) {
          this.isPlaying = true;
          this.lastTickMs = performance.now();
          this.onPlayStateChangeCallback?.(true, 'external-play');
        }
      });
      this.audioEl.addEventListener('error', () => {
        if (!this.isLocalMode) return;
        this.isPlaying = false;
        this.lastTickMs = 0;
        this.cancelFade();
        this.onPlayStateChangeCallback?.(false, 'error');
      });
      this.audioEl.addEventListener('stalled', () => {
        if (this.isLocalMode && this.isPlaying && this.audioEl?.paused && !this.internalPausing) {
          void this.audioEl.play().catch(() => {
            this.isPlaying = false;
            this.onPlayStateChangeCallback?.(false, 'error');
          });
        }
      });
    }
    return this.audioEl;
  }

  private ensureContext(attachAudioElement = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.bindVisibilityResume();
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.bassFilter = this.ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 180;

      this.midFilter = this.ctx.createBiquadFilter();
      this.midFilter.type = 'peaking';
      this.midFilter.frequency.value = 1100;
      this.midFilter.Q.value = 0.9;

      this.trebleFilter = this.ctx.createBiquadFilter();
      this.trebleFilter.type = 'highshelf';
      this.trebleFilter.frequency.value = 4200;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.bassFilter.connect(this.midFilter);
      this.midFilter.connect(this.trebleFilter);
      this.trebleFilter.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyProfile(this.activeProfile);
    }

    if (attachAudioElement && !this.isDirectAudio) {
      const el = this.ensureAudioElement();
      if (el && !this.mediaSource && this.ctx && this.bassFilter) {
        try {
          el.crossOrigin = 'anonymous';
          this.mediaSource = this.ctx.createMediaElementSource(el);
          this.mediaSource.connect(this.bassFilter);
          el.volume = 1;
        } catch {
          // If Web Audio attachment fails, fall back cleanly to direct element output
          this.isDirectAudio = true;
          el.volume = this.volume;
        }
      }
    }

    return this.ctx;
  }

  public setOnEnded(cb: (() => void) | null) {
    this.onEndedCallback = cb;
  }

  public setOnPlayStateChange(
    cb: ((playing: boolean, reason: 'external-pause' | 'external-play' | 'error') => void) | null
  ) {
    this.onPlayStateChangeCallback = cb;
  }

  public applyProfile(profile: AudioProfile) {
    this.activeProfile = profile;
    const gains = PROFILE_GAINS[profile];
    if (this.bassFilter && this.midFilter && this.trebleFilter && this.ctx) {
      const now = this.ctx.currentTime;
      this.bassFilter.gain.setTargetAtTime(gains.bass, now, 0.08);
      this.midFilter.gain.setTargetAtTime(gains.mid, now, 0.08);
      this.trebleFilter.gain.setTargetAtTime(gains.treble, now, 0.08);
    }
  }

  public setCrossfadeEnabled(enabled: boolean) {
    this.crossfadeEnabled = enabled;
    if (!enabled) {
      this.cancelFade();
      this.transitionMultiplier = 1;
      this.applyEffectiveVolume();
    }
  }

  private applyEffectiveVolume() {
    const effective = Math.max(0, Math.min(1, this.volume * this.transitionMultiplier));
    if (this.masterGain && this.ctx) {
      if (this.ctx.state === 'running' && (typeof document === 'undefined' || !document.hidden)) {
        this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.025);
      } else {
        this.masterGain.gain.value = effective;
      }
    }
    if (this.audioEl) {
      // Keep element volume at 1 when routed into Web Audio to avoid squaring gain
      this.audioEl.volume = this.isDirectAudio || !this.mediaSource ? effective : 1;
    }
  }

  private cancelFade() {
    if (this.fadeIntervalId !== null) {
      window.clearInterval(this.fadeIntervalId);
      this.fadeIntervalId = null;
    }
    if (this.pauseTimeoutId !== null) {
      window.clearTimeout(this.pauseTimeoutId);
      this.pauseTimeoutId = null;
    }
    if (this.fadeResolve) {
      const done = this.fadeResolve;
      this.fadeResolve = null;
      done();
    }
  }

  private rampMultiplier(to: number, durationMs: number): Promise<void> {
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (typeof window === 'undefined' || isHidden || durationMs <= 0 || !this.crossfadeEnabled) {
      this.cancelFade();
      this.transitionMultiplier = to;
      this.applyEffectiveVolume();
      return Promise.resolve();
    }

    if (this.fadeIntervalId !== null) {
      window.clearInterval(this.fadeIntervalId);
      this.fadeIntervalId = null;
    }
    if (this.fadeResolve) {
      const prev = this.fadeResolve;
      this.fadeResolve = null;
      prev();
    }

    const from = this.transitionMultiplier;
    const startMs = performance.now();

    return new Promise((resolve) => {
      this.fadeResolve = resolve;
      const tick = () => {
        // Snap immediately if user leaves the app mid-fade so Android WebView throttling never holds volume low
        if (typeof document !== 'undefined' && document.hidden) {
          this.cancelFade();
          this.transitionMultiplier = to === 1 || this.isPlaying ? 1 : to;
          this.applyEffectiveVolume();
          return;
        }
        const t = Math.min(1, (performance.now() - startMs) / durationMs);
        // Smooth cosine ease for natural perceived loudness
        const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
        this.transitionMultiplier = from + (to - from) * eased;
        this.applyEffectiveVolume();
        if (t >= 1) {
          if (this.fadeIntervalId !== null) {
            window.clearInterval(this.fadeIntervalId);
            this.fadeIntervalId = null;
          }
          this.fadeResolve = null;
          resolve();
        }
      };
      this.fadeIntervalId = window.setInterval(tick, 25);
    });
  }

  public setVolume(next: number) {
    this.volume = Math.max(0, Math.min(1, next));
    this.applyEffectiveVolume();
  }

  public setPlaybackRate(rate: number) {
    this.playbackRate = Math.max(0.5, Math.min(2, rate));
    if (this.audioEl) {
      this.audioEl.playbackRate = this.playbackRate;
    }
  }

  public loadTrack(track: Track, startTime = 0) {
    this.cancelFade();
    this.stopSynthLoop();
    const isNewTrack = this.currentTrack?.id !== track.id;
    this.currentTrack = track;
    this.tailFadeStartedForTrackId = null;
    this.synthTime = Math.max(0, startTime);
    this.synthStepIndex = Math.floor(startTime / (60 / Math.max(60, track.bpm)));
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (isNewTrack && this.crossfadeEnabled && !isHidden) {
      this.transitionMultiplier = 0.04;
    } else {
      this.transitionMultiplier = 1;
    }

    if (track.audioUrl) {
      this.isLocalMode = true;
      this.isDirectAudio = this.shouldUseDirectElement(track.audioUrl);
      const el = this.ensureAudioElement();
      if (el) {
        if (this.isDirectAudio) {
          el.removeAttribute('crossorigin');
          el.volume = this.volume * this.transitionMultiplier;
        } else {
          this.ensureContext(true);
          el.volume = this.mediaSource ? 1 : this.volume * this.transitionMultiplier;
        }
        if (el.src !== track.audioUrl) {
          el.src = track.audioUrl;
        }
        el.currentTime = Math.max(0, startTime);
        el.playbackRate = this.playbackRate;
      }
      if (this.isPlaying) {
        if (!this.isDirectAudio && this.ctx) {
          void this.ctx.resume().catch(() => {});
        }
        void el?.play().catch(() => {});
        if (isNewTrack && this.crossfadeEnabled) {
          void this.rampMultiplier(1, 680);
        }
      }
    } else {
      this.isLocalMode = false;
      this.isDirectAudio = false;
      if (this.audioEl) {
        this.internalPausing = true;
        this.audioEl.pause();
        this.internalPausing = false;
      }
      if (this.isPlaying) {
        this.startSynthLoop();
        if (isNewTrack && this.crossfadeEnabled) {
          void this.rampMultiplier(1, 680);
        }
      }
    }
  }

  public async play(track?: Track, isTrackStart = false) {
    this.cancelFade();
    const switching = Boolean(track && (!this.currentTrack || this.currentTrack.id !== track.id));
    if (switching && track) {
      this.loadTrack(track, 0);
    }
    this.isPlaying = true;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    const fadeInMs = !isHidden && this.crossfadeEnabled ? (switching || isTrackStart ? 680 : 240) : 0;
    if (fadeInMs > 0) {
      this.transitionMultiplier = Math.min(this.transitionMultiplier, switching || isTrackStart ? 0.05 : 0.12);
      this.applyEffectiveVolume();
    } else {
      this.transitionMultiplier = 1;
      this.applyEffectiveVolume();
    }

    if (this.isLocalMode) {
      const el = this.ensureAudioElement();
      if (this.isDirectAudio) {
        if (el) {
          try {
            await el.play();
          } catch (err) {
            const name = (err as { name?: string } | null)?.name;
            if (name !== 'AbortError') {
              this.isPlaying = false;
              this.lastTickMs = 0;
              this.onPlayStateChangeCallback?.(false, 'error');
              return;
            }
          }
          if (fadeInMs > 0 && this.isPlaying) void this.rampMultiplier(1, fadeInMs);
        }
        return;
      }

      const ctx = this.ensureContext(true);
      if (ctx && ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Browser autoplay policy may hold context until gesture
        }
      }
      if (el) {
        try {
          await el.play();
        } catch (err) {
          const name = (err as { name?: string } | null)?.name;
          if (name !== 'AbortError') {
            this.isPlaying = false;
            this.lastTickMs = 0;
            this.onPlayStateChangeCallback?.(false, 'error');
            return;
          }
        }
        if (fadeInMs > 0 && this.isPlaying) void this.rampMultiplier(1, fadeInMs);
      }
      return;
    }

    const ctx = this.ensureContext(false);
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Browser autoplay policy may hold context until gesture
      }
    }
    if (this.currentTrack) {
      this.lastTickMs = performance.now();
      this.startSynthLoop();
      if (fadeInMs > 0) void this.rampMultiplier(1, fadeInMs);
    }
  }

  public pause() {
    this.isPlaying = false;
    this.lastTickMs = 0;
    this.cancelFade();
    this.stopSynthLoop();

    const finishAudioPause = () => {
      this.internalPausing = true;
      try {
        if (this.audioEl && this.isLocalMode) {
          this.audioEl.pause();
        }
      } finally {
        this.internalPausing = false;
      }
      this.transitionMultiplier = 1;
      this.applyEffectiveVolume();
    };

    // Never defer pause behind requestAnimationFrame when backgrounded or screen-off;
    // when visible with crossfade enabled, use a snappy timer-guaranteed 70ms mute taper.
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (!isHidden && this.crossfadeEnabled && this.audioEl && this.isLocalMode && !this.audioEl.paused) {
      this.transitionMultiplier = 0.08;
      this.applyEffectiveVolume();
      this.pauseTimeoutId = window.setTimeout(() => {
        this.pauseTimeoutId = null;
        if (!this.isPlaying) finishAudioPause();
      }, 65);
      return;
    }
    finishAudioPause();
  }

  public getPlaybackSnapshot(): {
    currentTime: number;
    duration: number;
    isPlaying: boolean;
    bpm: number;
    trackId: string | null;
  } {
    const duration = this.currentTrack?.duration || 0;
    const rawDuration =
      this.isLocalMode && this.audioEl && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
        ? this.audioEl.duration
        : duration;
    return {
      currentTime: this.getCurrentTime(),
      duration: rawDuration,
      isPlaying: this.isPlaying,
      bpm: this.currentTrack?.bpm || 90,
      trackId: this.currentTrack?.id ?? null,
    };
  }

  public seek(seconds: number) {
    const duration = this.currentTrack?.duration || 180;
    const clamped = Math.max(0, Math.min(duration, seconds));
    if (this.isLocalMode && this.audioEl) {
      this.audioEl.currentTime = clamped;
    } else {
      this.synthTime = clamped;
      this.lastTickMs = performance.now();
      if (this.currentTrack) {
        this.synthStepIndex = Math.floor(clamped / (60 / Math.max(60, this.currentTrack.bpm)));
      }
    }
  }

  public getCurrentTime(): number {
    if (!this.currentTrack) return 0;
    let t = 0;
    let dur = this.currentTrack.duration || 0;
    if (this.isLocalMode && this.audioEl) {
      t = this.audioEl.currentTime || 0;
      if (Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
        dur = this.audioEl.duration;
      }
    } else {
      if (this.isPlaying) {
        const now = performance.now();
        if (this.lastTickMs > 0) {
          const dt = Math.min(0.25, (now - this.lastTickMs) / 1000);
          this.synthTime += dt * this.playbackRate;
        }
        this.lastTickMs = now;
        if (this.synthTime >= this.currentTrack.duration) {
          this.synthTime = this.currentTrack.duration;
          this.lastTickMs = 0;
          if (this.isPlaying && this.onEndedCallback) {
            this.onEndedCallback();
          }
        }
      }
      t = this.synthTime;
    }

    // Smooth end-of-track fade-out when app is visible; keep steady full volume when backgrounded
    const isHiddenNow = typeof document !== 'undefined' && document.hidden;
    if (!isHiddenNow && this.crossfadeEnabled && this.isPlaying && dur > 12) {
      const remaining = dur - t;
      if (remaining <= 2.4 && remaining > 0.05 && this.tailFadeStartedForTrackId !== this.currentTrack.id) {
        this.tailFadeStartedForTrackId = this.currentTrack.id;
        void this.rampMultiplier(0.06, Math.max(400, remaining * 920));
      } else if (remaining > 3.2 && this.tailFadeStartedForTrackId === this.currentTrack.id) {
        // User scrubbed backward before the tail fade
        this.tailFadeStartedForTrackId = null;
        void this.rampMultiplier(1, 220);
      }
    }
    return t;
  }

  private startSynthLoop() {
    this.stopSynthLoop();
    const ctx = this.ensureContext();
    if (!ctx || !this.currentTrack) return;

    this.lastTickMs = performance.now();
    this.triggerSynthStep();

    const bpm = Math.max(60, this.currentTrack.bpm || 82);
    const beatMs = (60 / bpm) * 1000;

    this.synthScheduler = window.setInterval(() => {
      if (!this.isPlaying || this.isLocalMode || !this.currentTrack) return;
      this.triggerSynthStep();
    }, Math.max(220, beatMs / this.playbackRate));
  }

  private stopSynthLoop() {
    this.lastTickMs = 0;
    if (this.synthScheduler !== null) {
      window.clearInterval(this.synthScheduler);
      this.synthScheduler = null;
    }
  }

  private triggerSynthStep() {
    const ctx = this.ctx;
    const dest = this.bassFilter;
    const track = this.currentTrack;
    if (!ctx || !dest || !track || ctx.state !== 'running') return;

    const recipe = track.synth ?? {
      rootMidi: 50,
      scaleIntervals: [0, 2, 3, 7, 10, 12],
      progression: [
        [0, 3, 7, 10],
        [-4, 0, 3, 7],
      ],
      padCutoff: 680,
      pulseStrength: 0.22,
      arpeggioRate: 2,
    };

    const now = ctx.currentTime;
    const step = this.synthStepIndex++;
    const beatSec = 60 / Math.max(60, track.bpm || 82);

    // Every 4 beats: warm low-passed ambient pad chord
    if (step % 4 === 0) {
      const chordIndex = Math.floor(step / 4) % recipe.progression.length;
      const chord = recipe.progression[chordIndex];
      const chordDur = beatSec * 4.2;

      chord.forEach((semi, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();

        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(recipe.rootMidi + semi), now);
        osc.detune.setValueAtTime((idx - 1.5) * 4.5, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(recipe.padCutoff, now);
        filter.Q.value = 0.7;

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.045, now + chordDur * 0.28);
        env.gain.exponentialRampToValueAtTime(0.0001, now + chordDur);

        osc.connect(filter);
        filter.connect(env);
        env.connect(dest);

        osc.start(now);
        osc.stop(now + chordDur + 0.08);
      });
    }

    // Soft rhythmic bass pulse on downbeats
    if (step % 2 === 0) {
      const subOsc = ctx.createOscillator();
      const subEnv = ctx.createGain();
      const chordIndex = Math.floor(step / 4) % recipe.progression.length;
      const rootSemi = recipe.progression[chordIndex][0] - 12;

      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(midiToFreq(recipe.rootMidi + rootSemi), now);
      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(recipe.pulseStrength * 0.38, now + 0.04);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + beatSec * 1.15);

      subOsc.connect(subEnv);
      subEnv.connect(dest);
      subOsc.start(now);
      subOsc.stop(now + beatSec * 1.2);
    }

    // Delicate crystalline bell pluck
    const arpIdx = (step * Math.max(1, Math.round(recipe.arpeggioRate))) % recipe.scaleIntervals.length;
    const pluckMidi = recipe.rootMidi + 12 + recipe.scaleIntervals[arpIdx];
    const pluckOsc = ctx.createOscillator();
    const pluckEnv = ctx.createGain();

    pluckOsc.type = 'sine';
    pluckOsc.frequency.setValueAtTime(midiToFreq(pluckMidi), now);
    pluckEnv.gain.setValueAtTime(0.0001, now);
    pluckEnv.gain.linearRampToValueAtTime(0.032, now + 0.018);
    pluckEnv.gain.exponentialRampToValueAtTime(0.0001, now + beatSec * 1.45);

    pluckOsc.connect(pluckEnv);
    pluckEnv.connect(dest);
    pluckOsc.start(now);
    pluckOsc.stop(now + beatSec * 1.5);
  }

  public getMetrics(): AudioMetrics {
    const bars: number[] = new Array(16).fill(0.06);

    if (this.analyser && this.freqData && this.isPlaying && this.ctx?.state === 'running') {
      this.analyser.getByteFrequencyData(this.freqData);
      const len = this.freqData.length;

      let sum = 0;
      let bassSum = 0;
      let midSum = 0;
      let trebleSum = 0;

      const bassEnd = Math.max(4, Math.floor(len * 0.14));
      const midEnd = Math.max(bassEnd + 4, Math.floor(len * 0.52));

      for (let i = 0; i < len; i++) {
        const v = this.freqData[i] / 255;
        sum += v;
        if (i < bassEnd) bassSum += v;
        else if (i < midEnd) midSum += v;
        else trebleSum += v;
      }

      const bass = bassSum / bassEnd;
      const mid = midSum / (midEnd - bassEnd);
      const treble = trebleSum / Math.max(1, len - midEnd);
      const energy = sum / len;

      for (let b = 0; b < 16; b++) {
        const start = Math.floor((b / 16) * (len * 0.72));
        const end = Math.max(start + 1, Math.floor(((b + 1) / 16) * (len * 0.72)));
        let acc = 0;
        for (let i = start; i < end; i++) acc += this.freqData[i];
        bars[b] = Math.max(0.08, Math.min(1, acc / ((end - start) * 255) * 1.55));
      }

      // If audio context just started and signal is very low, blend subtle BPM pulse
      if (energy < 0.025 && this.currentTrack) {
        return this.computeFallbackMetrics(this.currentTrack);
      }

      this.smoothedBeat = Math.max(bass * 1.35, this.smoothedBeat * 0.88);
      return {
        energy: Math.min(1, energy * 2.1),
        bass: Math.min(1, bass * 1.5),
        mid: Math.min(1, mid * 1.8),
        treble: Math.min(1, treble * 2.2),
        beatPulse: Math.min(1, this.smoothedBeat),
        bars,
      };
    }

    if (this.isPlaying && this.currentTrack) {
      return this.computeFallbackMetrics(this.currentTrack);
    }

    this.smoothedBeat *= 0.85;
    return {
      energy: 0.04,
      bass: 0.04,
      mid: 0.04,
      treble: 0.04,
      beatPulse: this.smoothedBeat,
      bars: bars.map((_, i) => 0.08 + Math.sin(i * 0.7) * 0.02),
    };
  }

  private computeFallbackMetrics(track: Track): AudioMetrics {
    const t = this.isPlaying ? performance.now() / 1000 : this.getCurrentTime();
    const trackTime = this.getCurrentTime();
    const bps = Math.max(1.0, (track.bpm || 92) / 60);
    const phase = (trackTime * bps) % 1;
    const kick = Math.pow(1 - phase, 2.4);
    const snare = Math.pow(Math.max(0, 1 - Math.abs(((trackTime * bps + 0.5) % 1) * 2 - 0.15)), 3.2);
    const envList = track.energyEnvelope;
    const envIdx =
      envList && envList.length > 0
        ? Math.min(envList.length - 1, Math.floor((trackTime / Math.max(1, track.duration)) * envList.length))
        : 0;
    const envBoost = envList && envList.length > 0 ? 0.65 + envList[envIdx] * 0.55 : 0.9;
    const wave = 0.5 + 0.5 * Math.sin(t * 2.7);
    const shimmer = 0.5 + 0.5 * Math.sin(t * 5.3 + 1.1);

    this.smoothedBeat = Math.max(kick * 0.95 * envBoost, this.smoothedBeat * 0.86);
    const bars = Array.from({ length: 16 }, (_, i) => {
      const norm = i / 15;
      const centerCurve = 1 - Math.pow(Math.abs(norm - 0.5) * 1.85, 1.6) * 0.48;
      const h1 = 0.5 + 0.5 * Math.sin(t * bps * Math.PI * 2 + i * 0.62);
      const h2 = 0.5 + 0.5 * Math.cos(t * bps * Math.PI * 1.35 - i * 0.95);
      const h3 = 0.5 + 0.5 * Math.sin(t * 4.8 + i * 1.45);
      const base = (0.18 + kick * 0.34 + snare * 0.16 + h1 * 0.24 + h2 * 0.16 + h3 * 0.12) * envBoost;
      return Math.max(0.14, Math.min(0.98, base * centerCurve));
    });

    return {
      energy: Math.min(1, (0.28 + kick * 0.38 + wave * 0.18) * envBoost),
      bass: Math.min(1, (0.24 + kick * 0.62) * envBoost),
      mid: Math.min(1, (0.26 + wave * 0.36 + snare * 0.18) * envBoost),
      treble: Math.min(1, (0.2 + shimmer * 0.34) * envBoost),
      beatPulse: Math.min(1, this.smoothedBeat),
      bars,
    };
  }

  public dispose() {
    this.cancelFade();
    this.stopSynthLoop();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const audioEngine = new TucanaAudioEngine();

export async function analyzeImportedAudioFile(file: File): Promise<{
  duration: number;
  bpmEstimate: number;
  energyEnvelope: number[];
}> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const duration = Math.max(1, Math.round(audioBuffer.duration));
    const channelData = audioBuffer.getChannelData(0);
    const energyEnvelope = computeEnergyEnvelopeFromBuffer(channelData, 32);

    // Light peak-spacing tempo estimate
    let peaks = 0;
    const threshold = 0.66;
    for (let i = 1; i < energyEnvelope.length - 1; i++) {
      if (
        energyEnvelope[i] > threshold &&
        energyEnvelope[i] >= energyEnvelope[i - 1] &&
        energyEnvelope[i] >= energyEnvelope[i + 1]
      ) {
        peaks++;
      }
    }
    const rawBpm = peaks > 2 ? Math.round((peaks / (duration / 60)) * 8) : 90;
    const bpmEstimate = Math.max(66, Math.min(138, rawBpm));
    void ctx.close();
    return { duration, bpmEstimate, energyEnvelope };
  } catch {
    return {
      duration: 195,
      bpmEstimate: 88,
      energyEnvelope: Array.from({ length: 32 }, (_, i) => Number((0.4 + Math.sin(i * 0.4) * 0.25).toFixed(2))),
    };
  }
}
