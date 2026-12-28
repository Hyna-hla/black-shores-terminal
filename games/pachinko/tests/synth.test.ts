import { describe, it, expect } from 'vitest';
import { CyberAudioSynth } from '../src/audio/synth';

describe('CyberAudioSynth voice limiting and pentatonic pitch scaling', () => {
  it('enforces <= 14 concurrent voice triggers per second', () => {
    const synth = new CyberAudioSynth();
    let allowed = 0;
    for (let i = 0; i < 30; i++) {
      if (synth.canEmitVoice(1000 + i * 10)) allowed++;
    }
    expect(allowed).toBe(14);
    expect(synth.canEmitVoice(2050)).toBe(true);
  });

  it('ascends pentatonic frequency cleanly with floor depth and pierceStreak', () => {
    const synth = new CyberAudioSynth();
    const f1 = synth.getPentatonicFreq(1, 0);
    const f5 = synth.getPentatonicFreq(5, 0);
    const f5Combo = synth.getPentatonicFreq(5, 4);
    expect(f5).toBeGreaterThan(f1);
    expect(f5Combo).toBeGreaterThan(f5);
    expect(f5Combo).toBeLessThanOrEqual(2400);
  });
});
