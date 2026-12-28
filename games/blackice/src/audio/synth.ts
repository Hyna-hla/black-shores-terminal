import type { FeedbackEvent } from '../types';

/**
 * Procedural Web Audio cyberpunk sound engine.
 * Resumes gracefully on the first user gesture and never throws in headless environments.
 */
export class CyberSynth {
  private ctx: AudioContext | null = null;
  muted = false;
  private output?: GainNode;
  private level = .55;
  set volume(value:number) {
    this.level=value;
    if(this.output) this.output.gain.value=value;
  }

  unlock(): void {
    if (this.muted) return;
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.output = this.ctx.createGain();
          this.output.gain.value = this.level;
          const limiter=this.ctx.createDynamicsCompressor();
          this.output.connect(limiter);
          limiter.connect(this.ctx.destination);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  play(ev: FeedbackEvent): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    switch (ev.type) {
      case 'click':
        this.tone(ctx, 'triangle', 620, 420, 0.045, 0.06, now);
        break;
      case 'buy':
        this.tone(ctx, 'triangle', 520, 780, 0.07, 0.08, now);
        this.tone(ctx, 'sine', 780, 1040, 0.09, 0.07, now + 0.055);
        break;
      case 'overclock':
        this.tone(ctx, 'sawtooth', 260, 420, 0.06, 0.05, now);
        break;
      case 'overclock_crit':
        this.tone(ctx, 'triangle', 523.25, 659.25, 0.08, 0.09, now);
        this.tone(ctx, 'sine', 783.99, 1046.5, 0.12, 0.09, now + 0.045);
        break;
      case 'deal':
        this.noiseSnap(ctx, 1200, 0.11, 0.16, now);
        this.noiseSnap(ctx, 2500, 0.035, 0.08, now + 0.05);
        this.noiseSnap(ctx, 2800, 0.08, 0.13, now + 0.115);
        this.tone(ctx,'sine',155,63,.08,.16, now+.21);
        break;
      case 'peek':
        this.tone(ctx, 'sine', 340, 820, 0.13, 0.08, now);
        this.noiseSnap(ctx, 3200, 0.04, 0.04, now);
        break;
      case 'bet':
        this.noiseSnap(ctx, 3300,.05,.09, now);
        this.tone(ctx, 'triangle', 960, 860, 0.035, 0.09, now);
        this.tone(ctx, 'triangle', 1420, 960, 0.04, 0.07, now + 0.04);
        break;
      case 'fold':
        this.tone(ctx, 'sine', 300, 150, 0.14, 0.07, now);
        break;
      case 'hack':
        [480, 720, 600, 960, 1280].forEach((f, i) => {
          this.tone(ctx, 'square', f, f * 1.04, 0.045, 0.045, now + i * 0.032);
        });
        break;
      case 'win_small':
        this.chord(ctx, [523.25, 659.25], 0.16, 0.08, now);
        break;
      case 'win_medium':
        this.chord(ctx, [523.25, 659.25, 783.99], 0.22, 0.09, now);
        this.tone(ctx, 'sine', 1046.5, 1046.5, 0.18, 0.07, now + 0.07);
        break;
      case 'win_big':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.tone(ctx, 'triangle', f, f * 1.01, 0.18, 0.09, now + i * 0.045);
        });
        this.tone(ctx, 'sine', 110, 55, 0.26, 0.13, now);
        break;
      case 'win_epic':
      case 'win_235':
        // Sub-bass impact + neon cyber fanfare
        this.tone(ctx, 'sine', 120, 38, 0.48, 0.22, now);
        [440, 554.37, 659.25, 880, 1108.73, 1318.5].forEach((f, i) => {
          this.tone(ctx, 'sawtooth', f, f * 1.015, 0.28, 0.06, now + i * 0.048);
        });
        break;
      case 'boss_bust':
      case 'fever_start':
      case 'ascend':
        this.tone(ctx, 'sine', 150, 34, 0.6, 0.24, now);
        this.noiseSnap(ctx, 900, 0.25, 0.11, now);
        [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.tone(ctx, 'triangle', f, f * 1.02, 0.35, 0.075, now + i * 0.05);
        });
        break;
      case 'loss':
        this.tone(ctx, 'sawtooth', 170, 74, 0.22, 0.08, now);
        this.tone(ctx, 'sine', 125, 58, 0.26, 0.09, now + 0.04);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    dur: number,
    vol: number,
    startTime: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + dur);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(gain);
    gain.connect(this.output!);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private chord(ctx: AudioContext, freqs: number[], dur: number, vol: number, startTime: number): void {
    for (const f of freqs) {
      this.tone(ctx, 'triangle', f, f, dur, vol / Math.sqrt(freqs.length), startTime);
    }
  }

  private noiseSnap(ctx: AudioContext, freq: number, dur: number, vol: number, startTime: number): void {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(1.8, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.output!);
    src.start(startTime);
  }
}
