import type { BuddyAmbientSound } from './storage';

/**
 * Zero-dependency offline Web Audio generator for soft brown noise and gentle rain.
 * Uses smooth gain ramping so toggling or adjusting volume never clicks.
 */
class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private activeKind: BuddyAmbientSound = 'off';

  private ensureCtx(): AudioContext | null {
    try {
      if (!this.ctx) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildBuffer(ctx: AudioContext, kind: 'brown' | 'rain'): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (kind === 'brown') {
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 2.8;
      }
    } else {
      // Soft pink-tinted rain with occasional gentle droplet texture
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        const drop = Math.random() > 0.9992 ? (Math.random() - 0.5) * 0.45 : 0;
        data[i] = (b0 + b1 + b2) * 1.45 + drop;
      }
    }
    return buffer;
  }

  apply(kind: BuddyAmbientSound, volume: number): void {
    const clampedVol = Math.min(1, Math.max(0, volume));
    if (kind === 'off' || clampedVol <= 0.005) {
      this.stop();
      return;
    }

    const ctx = this.ensureCtx();
    if (!ctx) return;

    if (this.activeKind === kind && this.masterGain) {
      const target = kind === 'brown' ? clampedVol * 0.22 : clampedVol * 0.16;
      this.masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.18);
      return;
    }

    this.stop(true);

    const src = ctx.createBufferSource();
    src.buffer = this.buildBuffer(ctx, kind);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = kind === 'brown' ? 'lowpass' : 'bandpass';
    filter.frequency.value = kind === 'brown' ? 420 : 1250;
    filter.Q.value = kind === 'brown' ? 0.7 : 0.45;

    const gain = ctx.createGain();
    const target = kind === 'brown' ? clampedVol * 0.22 : clampedVol * 0.16;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.source = src;
    this.filter = filter;
    this.masterGain = gain;
    this.activeKind = kind;
  }

  stop(immediate = false): void {
    if (!this.source || !this.masterGain || !this.ctx) {
      this.activeKind = 'off';
      return;
    }
    const oldSrc = this.source;
    const oldGain = this.masterGain;
    const oldFilter = this.filter;
    const ctx = this.ctx;
    this.source = null;
    this.masterGain = null;
    this.filter = null;
    this.activeKind = 'off';

    try {
      if (immediate) {
        oldSrc.stop();
        oldSrc.disconnect();
        oldFilter?.disconnect();
        oldGain.disconnect();
      } else {
        oldGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1);
        window.setTimeout(() => {
          try {
            oldSrc.stop();
            oldSrc.disconnect();
            oldFilter?.disconnect();
            oldGain.disconnect();
          } catch {
            // ignore already stopped
          }
        }, 280);
      }
    } catch {
      // ignore teardown errors
    }
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();
