"""Render 潮光序, the original Black Shores opening, in the three picture edits.

Developer tool only. Requires numpy, scipy, soundfile and earshot 1.0.0.
The desktop build ships the rendered stereo Vorbis files and needs no Python.
"""
import argparse
from pathlib import Path
from functools import lru_cache

import numpy as np
from scipy import signal
import soundfile as sf
from earshot.synth import played, master

SR = played.SR
ROOT = Path(__file__).resolve().parents[1]
# Ink, horizon, sky, full title, departure, cut. Retime the performance,
# never the recordings, so the harps and piano keep their natural pitch.
EDITS = {
    'cape':    (0, 1.62, 3.22, 4.82, 6.82, 8.556),
    'harbor':  (0, 1.34, 2.59, 3.85, 5.85, 7.59),
    # Classic has a longer brush reveal, then a light sweep at 8.90s.
    'classic': (0, 2.30, 5.74, 8.93, 10.12, 10.8),
}


def ramp(t, a, b):
    x = np.clip((t-a)/(b-a), 0, 1)
    return x*x*(3-2*x)


def band(x, low, high):
    return signal.sosfilt(signal.butter(2, (low, high), 'bandpass', fs=SR, output='sos'), x, axis=0)


def pan(x, p):
    return x * np.sqrt([1-p, 1+p])


def normal(x):
    return x / (np.mean(x*x)**.5 + 1e-12)


@lru_cache(maxsize=64)
def key(inst, pitch, touch, seed):
    # Single acoustic notes only. All phrasing, harmony and timing are below.
    y = played.note(inst, pitch, energy=touch, seed=seed, bright=-.55, hard=-.17)
    y = band(y[:SR*4], 70, 8600 if inst == 'harp' else 6800)
    # Anchor the melody in the closer microphone. Simple L+R mono can cancel
    # the D at the end, especially on small speakers. Keep more width on harp.
    mic = int(np.argmax(np.mean(y[:SR//4]**2, axis=0)))
    centre = .8*y[:, mic] + .2*y[:, 1-mic]
    side = (.29 if inst == 'harp' else .17)*(y[:, 0]-y[:, 1])
    direct = np.column_stack((centre+side, centre-side))
    return normal(direct)*np.sqrt(np.mean(y*y))


def section(t, midi, rng):
    """Three desks of bowed strings, each with a different bow and vibrato."""
    f = 440 * 2**((midi-69)/12)
    out = np.zeros((len(t), 2))
    for i, spread in enumerate((-.74, .67, .08)):
        vibrato = np.sin(np.pi*2*rng.uniform(4.42, 5.25)*t + rng.uniform(0, 6.28))
        drift = np.sin(2*np.pi*.56*t + i*1.75)
        cents = (-5, 5, .2)[i] + drift*2.2 + vibrato*4.1*ramp(t, .16, .67)
        phase = (2*np.pi*f/SR)*np.cumsum(2**(cents/1200)) + rng.uniform(0, 6.28)
        raw = np.zeros_like(t)
        for h in range(1, min(18, int(7200/f))):
            formant = 1 + .46*np.exp(-((h*f-670)/250)**2) + .29*np.exp(-((h*f-2210)/495)**2)
            raw += formant*np.sin(phase*h+rng.uniform(-.65,.65))*(h**-1.27)*np.exp(-h*f/3980)
        out += pan((raw*(1+.07*drift))[:, None], spread)
    return normal(out)


def space(x, rng):
    """Stereo early reflections and a longer, darker diffuse tail."""
    t = np.arange(round(3.25*SR))/SR
    wet = np.zeros_like(x)
    for i in range(2):
        noise = rng.standard_normal(len(t))
        body = band(noise, 180, 4300)*np.exp(-t*3.18)
        air = band(noise, 4100, 9200)*np.exp(-t*6.7)
        ir = (body+.38*air)*ramp(t, .032, .094)
        ir *= .335/np.linalg.norm(ir)
        for delay, level in ((.024,.095), (.042,.074), (.059,.05), (.086,.055)):
            ir[round(SR*(delay+rng.uniform(-.004,.004)))] += level
        source = x[:,i]*.77 + x[:,1-i]*.23
        wet[:,i] = signal.fftconvolve(source, ir)[:len(x)]
    return wet


def score(edit):
    times = EDITS[edit]
    at = lambda t: float(np.interp(t, EDITS['cape'], times))
    rng = np.random.default_rng(27321)
    t = np.arange(round(SR*times[-1]))/SR
    keys, bows, water = (np.zeros((len(t), 2)) for _ in range(3))

    def play(pos, pitch, gain, length, stereo, harp=False):
        offset = round(at(pos)*SR)
        y = key('harp' if harp else 'upright_piano', pitch, -.41 if gain < .48 else -.27, pitch+int(pos*10))
        y = y[:len(t)-offset]
        gate = 1-ramp(t[:len(y)], length*.73, length)
        keys[offset:offset+len(y)] += pan(y, stereo)*(gain*gate[:,None])

    # F#–C#–E–D. The first two strokes leave the lens alone in the blue.
    for event in [
        (.105,78,.52,2.5,.12), (.585,73,.39,1.76,-.12), (.983,76,.46,1.65,.08),
        (1.617,74,.66,2.35,-.06), (2.208,71,.41,1.95,.1), (2.768,69,.32,1.72,-.05),
        (3.218,76,.42,1.48,.11), (3.788,73,.36,1.25,-.04), (4.064,69,.25,.81,.03),
        (4.812,78,.83,3.12,.04), (5.62,76,.42,2.25,.13), (6.026,69,.31,1.63,-.14),
        (6.795,74,.38,1.67,-.03),
    ]:
        play(*event)
    # Left hand and harp answer across the panorama.
    for event in [
        (.013,47,.24,2.2,-.23), (.296,54,.20,1.6,-.13), (.792,62,.15,1.5,-.21),
        (1.576,55,.30,2.08,-.26), (1.654,62,.23,1.91,-.17), (2.414,66,.13,1.3,.12),
        (3.181,57,.25,1.75,-.26), (3.244,64,.24,1.51,-.16),
        (4.774,50,.47,3.09,-.21), (4.802,57,.34,2.83,-.16), (4.84,66,.32,2.7,-.08),
        (5.988,62,.18,1.99,-.12),
    ]:
        play(*event)
    for event in [
        (.42,66,.085,1.59,-.54), (1.208,69,.12,1.77,.34), (1.419,73,.12,1.72,.47),
        (1.652,81,.132,2.1,.42), (1.99,62,.13,1.56,-.36), (2.354,69,.10,1.8,-.25),
        (2.604,74,.088,1.38,.2), (3.42,64,.12,1.24,-.46), (3.64,71,.11,1.6,-.32),
        (4.165,61,.11,1.21,-.37), (4.373,64,.13,1.75,-.24), (4.557,71,.14,1.83,.04),
        (4.683,76,.16,1.74,.19), (4.825,86,.21,2.59,.39),
        (5.196,69,.145,2.1,.3), (5.462,74,.092,1.77,.48),
        (6.424,81,.088,1.47,-.28), (6.828,86,.081,1.46,-.5),
    ]:
        play(*event, harp=True)
    if edit == 'classic':
        play(2.93, 66, .23, 1.48, -.14)
        play(3.55, 71, .28, 1.41, .10)
        play(4.42, 76, .23, .98, -.08)

    # Gmaj9 opens under the island, Asus2 turns into Dadd9 at the wordmark.
    for start, peak, end, chord, gain in [
        (0, 1.15, 2.05, (35,54,57,62,66), .84),
        (1.08, 2.15, 3.63, (31,50,59,66,69), 1.13),
        (2.80, 3.91, 4.87, (33,52,57,61,71), .99),
        (4.45, 5.22, 7.96, (38,45,57,64,66), 1.3),
    ]:
        i, j = round(at(start)*SR), round(at(end)*SR)
        local = t[i:j]-at(start)
        swell = ramp(t[i:j],at(start),at(peak))*(1-ramp(t[i:j], at(peak+.27),at(end)))
        for note, level in zip(chord, (.033,.016,.014,.012,.0095)):
            bows[i:j] += section(local, note, rng)*(gain*level*swell[:,None])

    # A long tide under the scenery and a shorter breath as the logo recedes.
    for i in range(2):
        wash = normal(band(rng.normal(size=len(t)), 300, 2460))
        foam = normal(band(rng.normal(size=len(t)), 1740, 9260))
        for a,b,c,level in [(.01,1.52,3.51,.004), (3.05,4.68,5.63,.0061), (6.6,7.33,8.4,.0029)]:
            env = ramp(t,at(a),at(b))*(1-ramp(t,at(b),at(c)))
            water[:,i] += (wash+.34*foam)*env*level
    # Light ringing overtones and the low resonance of the landing chord.
    for pos,pitch,strength,ring in [(.107,90,.007,.39),(1.62,81,.006,.51),(4.81,86,.011,.69),
                                    (4.788,38,.068,.54),(6.81,86,.004,.34)]:
        u = np.maximum(0,t-at(pos))
        phase = 2*np.pi*440*2**((pitch-69)/12)*u
        env = strength*ramp(u,0,.016)*np.exp(-u/ring)
        for ch,detune in enumerate((.99967,1.00033)):
            water[:,ch] += env*(np.sin(phase*detune)+.17*np.sin(phase*2.003*detune))
    wet = space(keys*1.04+bows*.82+water, rng)
    wet = .85*wet + .15*wet[:, ::-1]
    y = band(keys+bows+water+wet, 32, 15800)
    y *= (ramp(t,0,.018)*(1-ramp(t, times[-1]-.98, times[-1]-.032)))[:,None]
    y *= 10**(min(-13.9-master.loudness(y), -2.9-master.true_peak_db(y))/20)
    return y


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--out', type=Path, default=ROOT/'assets/music')
    ap.add_argument('--wav', type=Path, help='Also save the main lossless master here')
    ap.add_argument('--edit', choices=list(EDITS), help='Render only this edit')
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for variant in ([args.edit] if args.edit else EDITS):
        mix = score(variant)
        path = args.out/f'opening-{variant}.ogg'
        # The Windows Vorbis writer allocates scratch space on the stack per call.
        # Bound the block size even when rendering an extended version.
        with sf.SoundFile(path, 'w', SR, 2, subtype='VORBIS', compression_level=.31) as output:
            for i in range(0, len(mix), 8192):
                output.write(mix[i:i+8192])
        if args.wav and variant == 'cape':
            sf.write(args.wav, mix, SR, subtype='PCM_24')
        decoded, rate = sf.read(path)
        assert decoded.shape == mix.shape and rate == SR
        print(f'{path.name}  {len(mix)/SR:.3f}s  max momentary {master.loudness(decoded):.1f} LUFS'
              f'  true peak {master.true_peak_db(decoded):.1f} dBTP')
