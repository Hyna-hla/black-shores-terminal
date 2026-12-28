import type { SimEvent } from '../sim/types';

// D-minor cyber pentatonic scale (Hz) spanning 3+ octaves
const PENTATONIC_SCALE = [
  293.66, 349.23, 392.0, 440.0, 523.25,
  587.33, 698.46, 783.99, 880.0, 1046.5,
  1174.66, 1396.91, 1567.98, 1760.0, 2093.0, 2349.32,
];

const FEVER_BASS_NOTES = [73.42, 73.42, 87.31, 98.0, 73.42, 110.0, 98.0, 87.31]; // D2 minor synthwave riff
const MAX_VOICES_PER_SEC = 14;
const FEVER_STEP_SEC = 60 / 145 / 2; // 145 BPM 8th notes (~0.2069s)

export class CyberAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.65;
  private voiceTimestamps: number[] = [];
  private feverStepTimer = 0;
  private feverStepIndex = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.45;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.ratio.value = 5;
      this.masterGain.connect(limiter);
      limiter.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public click(drop = false): void {
    this.playTone(drop ? 300 : 570, drop ? 0.065 : 0.085, 'sine', 0.14, drop ? 125 : 850);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.45;
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.45;
    }
  }

  public canEmitVoice(nowMs = Date.now()): boolean {
    const cutoff = nowMs - 1000;
    while (this.voiceTimestamps.length > 0 && this.voiceTimestamps[0] <= cutoff) {
      this.voiceTimestamps.shift();
    }
    if (this.voiceTimestamps.length >= MAX_VOICES_PER_SEC) {
      return false;
    }
    this.voiceTimestamps.push(nowMs);
    return true;
  }

  public getPentatonicFreq(floorIndex: number, pierceStreak: number): number {
    const idx = Math.max(
      0,
      Math.min(
        PENTATONIC_SCALE.length - 1,
        Math.floor((floorIndex - 1) * 0.75) + Math.min(6, pierceStreak),
      ),
    );
    return PENTATONIC_SCALE[idx];
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainLevel: number,
    freqEnd?: number,
    delaySec = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainLevel, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  public tickFeverMusic(feverActive: boolean, dt: number): void {
    if (!feverActive) {
      this.feverStepTimer = 0;
      this.feverStepIndex = 0;
      return;
    }
    this.feverStepTimer += dt;
    while (this.feverStepTimer >= FEVER_STEP_SEC) {
      this.feverStepTimer -= FEVER_STEP_SEC;
      const note = FEVER_BASS_NOTES[this.feverStepIndex % FEVER_BASS_NOTES.length];
      this.playTone(note, 0.16, 'sawtooth', 0.24, note * 0.96);
      if (this.feverStepIndex % 2 === 0) {
        this.playTone(note * 4, 0.09, 'triangle', 0.1);
      }
      this.feverStepIndex++;
    }
  }

  public handleEvents(events: SimEvent[], _feverActive: boolean, nowMs = Date.now()): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    for (const ev of events) {
      switch (ev.type) {
        case 'peg_hit':
          if (this.canEmitVoice(nowMs)) {
            const f = this.getPentatonicFreq(ev.floor, ev.pierceStreak);
            this.playTone(f, 0.075, ev.electrified ? 'sawtooth' : 'sine', 0.16, f * 1.04);
          }
          break;
        case 'rim_miss':
          if (this.canEmitVoice(nowMs)) {
            this.playTone(460, 0.18, 'triangle', 0.22, 195);
          }
          break;
        case 'friendly_fire':
          this.playTone(620, 0.1, 'sawtooth', 0.28, 220);
          this.playTone(420, 0.14, 'square', 0.22, 140, 0.09);
          break;
        case 'decoy_eject':
          if (this.canEmitVoice(nowMs)) {
            this.playTone(230, 0.16, 'sawtooth', 0.24, 105);
          }
          break;
        case 'lock_charge':
          if (this.canEmitVoice(nowMs)) {
            const ratio = ev.charge / Math.max(1, ev.needed);
            this.playTone(340 + ratio * 520, 0.09, 'triangle', 0.22);
          }
          break;
        case 'lock_open':
          this.playTone(440, 0.14, 'triangle', 0.26, 880);
          this.playTone(660, 0.2, 'sine', 0.24, 1320, 0.06);
          break;
        case 'slot_spin':
          if (this.canEmitVoice(nowMs)) this.playTone(530 + ev.reel * 160,0.12,'triangle',0.15,840 + ev.reel*160);
          break;
        case 'slot_jackpot':
          [587.33, 783.99, 1046.5, 1174.66].forEach((f, idx) => {
            this.playTone(f, 0.22, 'triangle', 0.26, f * 1.02, idx * 0.065);
          });
          break;
        case 'slot_bolt':
          this.playTone(880, 0.18, 'sawtooth', 0.2, 1760);
          break;
        case 'slot_troll':
          this.playTone(310, 0.12, 'square', 0.2, 180);
          this.playTone(220, 0.18, 'square', 0.2, 110, 0.11);
          break;
        case 'breach':
          if (this.canEmitVoice(nowMs)) {
            const f = this.getPentatonicFreq(ev.nextFloor, ev.pierceStreak);
            this.playTone(f, 0.16, 'triangle', 0.24, f * 1.25);
          }
          break;
        case 'first_breach':
          [440, 587.33, 880, 1174.66].forEach((f, idx) => {
            this.playTone(f, 0.28, 'triangle', 0.28, f, idx * 0.075);
          });
          break;
        case 'pwned':
          this.playTone(180, 0.28, 'sawtooth', 0.34, 70);
          this.playTone(880, 0.25, 'triangle', 0.26, 1320, 0.08);
          break;
        case 'boss_hit':
          if (this.canEmitVoice(nowMs)) {
            this.playTone(ev.siege ? 210 : 150, 0.12, 'sawtooth', ev.siege ? 0.32 : 0.18, 65);
          }
          break;
        case 'boss_kill':
          this.playTone(130, 0.55, 'sawtooth', 0.4, 42);
          [587.33, 880, 1174.66, 1760].forEach((f, idx) => {
            this.playTone(f, 0.35, 'triangle', 0.28, f, 0.12 + idx * 0.08);
          });
          break;
        case 'warp_beam':
          if (this.canEmitVoice(nowMs)) {
            this.playTone(380, 0.18, 'sine', 0.18, 1240);
          }
          break;
        case 'fever_start':
          this.playTone(146.83, 0.3, 'sawtooth', 0.35, 587.33);
          this.playTone(587.33, 0.35, 'triangle', 0.3, 1174.66, 0.1);
          break;
        case 'skill_cast':
          this.playTone(720, 0.26, 'sine', 0.28, 220);
          break;
        case 'nudge':
          this.playTone(165, 0.09, 'triangle', 0.28, 90);
          break;
        case 'tilt_lock':
          this.playTone(180, 0.25, 'square', 0.28, 95);
          break;
      }
    }
  }
}
