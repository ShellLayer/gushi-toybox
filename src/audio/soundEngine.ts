import type { SoundEffectType } from '../types';
import { classroomMuted } from '../classroom';

const PENTATONIC_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
const LULLABY_PATTERN = [0, 2, 3, 4, 3, 2, 1, 2, 4, 5, 4, 3, 2, 0];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmEnabled = true;
  private bgmDucked = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private noteCounter = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || classroomMuted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.72;
        this.masterGain.connect(this.ctx.destination);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.bgmEnabled ? 0.042 : 0;
        this.bgmGain.connect(this.masterGain);
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  public recordingContext(): AudioContext | null {
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().catch(() => {});
      if (navigator.userActivation?.isActive) {
        // On iOS the first source may need to start during the tap, before file decoding completes.
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.onended = () => silent.disconnect();
        silent.start();
      }
    }
    return ctx;
  }

  public unlockAudio(): void {
    if (!this.recordingContext()) return;
    if (this.bgmEnabled && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public setBgmActive(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(classroomMuted ? 0 : 0.72, this.ctx.currentTime);
    }
    const ctx = this.ensureContext();
    if (ctx && this.bgmGain) {
      const target = enabled ? (this.bgmDucked ? 0.012 : 0.042) : 0;
      this.bgmGain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
    }
    if (enabled && this.bgmTimer === null && ctx) {
      this.startBgmLoop();
    } else if (!enabled && this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  public duckBgm(ducking: boolean): void {
    this.bgmDucked = ducking;
    if (!this.ctx || !this.bgmGain) return;
    const target = this.bgmEnabled ? (ducking ? 0.012 : 0.042) : 0;
    this.bgmGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null) return;
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || !this.bgmGain || this.ctx.state !== 'running') {
        return;
      }
      const noteIdx = LULLABY_PATTERN[this.bgmStep % LULLABY_PATTERN.length];
      this.bgmStep += 1;
      const freq = PENTATONIC_FREQS[noteIdx] * 0.5; // Warm lower octave C4-A4
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.6, now + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      osc.connect(env);
      env.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.82);
    }, 820);
  }

  public playPentatonicNote(index?: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});

    const idx =
      typeof index === 'number'
        ? Math.abs(index) % PENTATONIC_FREQS.length
        : this.noteCounter++ % PENTATONIC_FREQS.length;
    const freq = PENTATONIC_FREQS[idx];
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.18, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);
    env.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.6);
    osc2.stop(now + 0.6);
  }

  public playSoftTap(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.08);
    env.gain.setValueAtTime(0.14, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBubblePop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    env.gain.setValueAtTime(0.2, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playGooseHonk(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    [0, 0.16].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = 'sawtooth';
      const baseFreq = idx === 0 ? 310 : 340;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, t + 0.12);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, t);
      filter.Q.setValueAtTime(3.2, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playWaterSplash(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    // Gentle filtered noise burst
    const bufferSize = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.22);
    filter.Q.value = 1.6;

    const noiseEnv = ctx.createGain();
    noiseEnv.gain.setValueAtTime(0.18, now);
    noiseEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    noise.connect(filter);
    filter.connect(noiseEnv);
    noiseEnv.connect(this.masterGain);
    noise.start(now);

    // Droplet chime
    const dropOsc = ctx.createOscillator();
    const dropEnv = ctx.createGain();
    dropOsc.type = 'sine';
    dropOsc.frequency.setValueAtTime(520, now + 0.04);
    dropOsc.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
    dropEnv.gain.setValueAtTime(0.15, now + 0.04);
    dropEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    dropOsc.connect(dropEnv);
    dropEnv.connect(this.masterGain);
    dropOsc.start(now + 0.04);
    dropOsc.stop(now + 0.22);
  }

  public playBirdChirp(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    [0, 0.14].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1750, t);
      osc.frequency.exponentialRampToValueAtTime(2750, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(2050, t + 0.11);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.16, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      osc.connect(env);
      env.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  public playWindRain(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    const duration = 1.15;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.05 * white) / 1.05;
      data[i] = lastOut * 2.5;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.18, now + 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    source.start(now);

    // Gentle raindrop notes
    [0.12, 0.34, 0.58, 0.82].forEach((offset, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(PENTATONIC_FREQS[(i + 2) % PENTATONIC_FREQS.length], now + offset);
      g.gain.setValueAtTime(0.09, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.28);
      o.connect(g);
      g.connect(this.masterGain!);
      o.start(now + offset);
      o.stop(now + offset + 0.3);
    });
  }

  public playCelebration(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 880.0, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.22, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(env);
      env.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  public playByType(type: SoundEffectType): void {
    switch (type) {
      case 'goose':
        this.playGooseHonk();
        break;
      case 'water':
        this.playWaterSplash();
        break;
      case 'bird':
        this.playBirdChirp();
        break;
      case 'wind':
        this.playWindRain();
        break;
      case 'pentatonic':
      default:
        this.playPentatonicNote();
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
