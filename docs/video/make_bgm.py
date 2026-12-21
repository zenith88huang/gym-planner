"""GymPlanner demo film — original, royalty-free procedural score.

83 seconds, 44.1 kHz / 16-bit stereo WAV.
A quiet, warm synth score: Am9 – Fmaj7 – Cmaj7 – G6, soft sub pulse,
light hi-hat air, a sparse plucked shimmer, gentle transition whooshes
and tiny UI ticks on the same beats as the film. No external samples.
"""
from pathlib import Path
import wave
import numpy as np

ROOT = Path(__file__).resolve().parent
SR = 44100
DUR = 83.0
N = int(round(SR * DUR))
BPM = 92.0
BEAT = 60.0 / BPM
CHORD_BEATS = 4
CHORD_DUR = BEAT * CHORD_BEATS
rng = np.random.default_rng(20261218)
TAU = 2 * np.pi

L = np.zeros(N, dtype=np.float32)
R = np.zeros(N, dtype=np.float32)


def add(buf, start_sec, sig, gain=1.0):
    i0 = int(round(start_sec * SR))
    if i0 >= N:
        return
    a = max(0, -i0)
    i0 = max(0, i0)
    n = min(len(sig) - a, N - i0)
    if n > 0:
        buf[i0:i0 + n] += (sig[a:a + n].astype(np.float32) * gain)


def stereo_add(start_sec, left, right, gain=1.0):
    add(L, start_sec, left, gain)
    add(R, start_sec, right, gain)


def hz(m):
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def raised_cos(x):
    x = np.clip(x, 0.0, 1.0)
    return 0.5 - 0.5 * np.cos(np.pi * x)


CHORDS = {
    'Am9':   [45, 52, 55, 59, 60, 64],          # A2 E3 G3 B3 C4 E4
    'Fmaj7': [41, 48, 52, 57, 60, 67],          # F2 C3 E3 A3 C4 G4
    'Cmaj7': [48, 55, 59, 64, 67],              # C3 G3 B3 E4 G4
    'G6':    [43, 50, 55, 59, 64, 67],          # G2 D3 G3 B3 E4 G4
}
PROG = ['Am9', 'Fmaj7', 'Cmaj7', 'G6']

# ── warm, slowly blooming pad chords ─────────────────────────────────────
chord_count = int(np.ceil(DUR / CHORD_DUR)) + 1
for ci in range(chord_count):
    # Resolve the final bars gently onto Cmaj7, then let it fade with the image.
    if ci == 30:
        name = 'Fmaj7'
    elif ci >= 31:
        name = 'Cmaj7'
    else:
        name = PROG[ci % 4]
    notes = CHORDS[name]
    start = ci * CHORD_DUR - 0.16
    dur = CHORD_DUR + 1.35
    n = int(dur * SR)
    tt = np.arange(n, dtype=np.float32) / SR
    a_env = raised_cos(tt / 0.72)
    r_env = raised_cos((dur - tt) / 1.22)
    env = a_env * r_env
    # slow speaker-to-speaker breathing
    drift = 1.0 + 0.035 * np.sin(TAU * 0.083 * tt + ci * 0.7)
    for k, midi in enumerate(notes):
        f = hz(midi)
        # each note has a slightly different stereo detune; this is the chorus
        det_l = 2 ** ((-3.2 - 0.35 * k) / 1200.0)
        det_r = 2 ** ((3.0 + 0.35 * k) / 1200.0)
        vib_l = 0.0022 * np.sin(TAU * (0.15 + 0.011 * k) * tt + k * 1.1 + ci * .2)
        vib_r = 0.0020 * np.sin(TAU * (0.14 + 0.013 * k) * tt + k * .9 + ci * .17)
        ph_l = TAU * f * det_l * tt + vib_l
        ph_r = TAU * f * det_r * tt + vib_r
        # soft upper partials for a felt-piano/pad hybrid rather than a pure sine
        sig_l = np.sin(ph_l) + 0.18 * np.sin(2 * ph_l + .3) + 0.055 * np.sin(3 * ph_l + .7)
        sig_r = np.sin(ph_r + .21) + 0.16 * np.sin(2 * ph_r + .5) + 0.05 * np.sin(3 * ph_r + .2)
        weight = 0.046 if k < 2 else (0.038 if k < 4 else 0.030)
        if midi == 41 or midi == 43:
            weight = 0.040
        # pan gently by register so the chord feels wide but centred
        pan = 0.5 + 0.28 * (k / max(1, len(notes) - 1) - 0.5)
        gl = np.sqrt(1 - pan) * 1.05
        gr = np.sqrt(pan) * 1.05
        stereo_add(start, sig_l * env * drift * weight * gl, sig_r * env * drift * weight * gr)
    # a quiet sub-octave root anchors each chord without becoming a bass line
    root = notes[0] - 12 if notes[0] >= 48 else notes[0]
    fsub = hz(root)
    sub = np.sin(TAU * fsub * tt + .1) * env * 0.028
    add(L, start, sub, 1.0); add(R, start, sub, 1.0)

# ── sparse high shimmer, every two beats, like light catching on glass ────
for j, ev_t in enumerate(np.arange(BEAT * 3, DUR - 5.0, BEAT * 2)):
    ci = int((ev_t + 0.01) / CHORD_DUR)
    name = 'Fmaj7' if ci == 30 else ('Cmaj7' if ci >= 31 else PROG[ci % 4])
    source = CHORDS[name]
    midi = [72, 76, 79, 84, 81, 74][j % 6]
    # keep it diatonic-ish to the chord by choosing from a small safe pool
    if name == 'Am9':
        midi = [72, 76, 79, 83][j % 4]
    elif name == 'Fmaj7':
        midi = [72, 76, 79, 84][j % 4]
    elif name == 'Cmaj7':
        midi = [71, 76, 79, 83][j % 4]
    else:
        midi = [71, 74, 79, 83][j % 4]
    f = hz(midi)
    dur = 1.9
    n = int(dur * SR)
    tt = np.arange(n, dtype=np.float32) / SR
    env = (1 - np.exp(-tt / 0.008)) * np.exp(-tt / 0.47)
    mod = 1 + 0.10 * np.sin(TAU * 4.7 * tt + j)
    sig = (np.sin(TAU * f * tt) + 0.22 * np.sin(TAU * 2 * f * tt)) * env * mod
    pan = 0.5 + 0.28 * np.sin(j * 1.7)
    stereo_add(ev_t - 0.02, sig * (1 - pan) * .030, sig * pan * .030)

# ── soft heartbeat kick (every beat) ─────────────────────────────────────
k = 0
for bt in np.arange(0.0, DUR - 1.0, BEAT):
    # let the opening breathe for the first two beats
    if bt < BEAT * 2 - 0.01:
        k += 1
        continue
    n = int(0.34 * SR)
    tt = np.arange(n, dtype=np.float32) / SR
    env = (1 - np.exp(-tt / 0.004)) * np.exp(-tt / 0.085)
    # a subtle downward pitch bend gives a soft, round thump
    freq = 63.0 - 13.0 * np.clip(tt / .12, 0, 1)
    phase = TAU * np.cumsum(freq) / SR
    sig = (np.sin(phase) + 0.10 * np.sin(2 * phase)) * env
    accent = 1.0 if k % 4 == 0 else 0.74
    stereo_add(bt, sig * .074 * accent, sig * .074 * accent)
    k += 1

# ── hint of brushed air on the eighth notes (starts after the opening) ───
for j, bt in enumerate(np.arange(BEAT * 5, DUR - 6.0, BEAT * .5)):
    n = int(0.09 * SR)
    tt = np.arange(n, dtype=np.float32) / SR
    noise = rng.standard_normal(n).astype(np.float32)
    # high-pass: remove slow body; keep a light, airy tick only
    kk = np.ones(17, dtype=np.float32) / 17.0
    air = noise - np.convolve(noise, kk, mode='same')
    env = (1 - np.exp(-tt / .0015)) * np.exp(-tt / .018)
    sig = air * env
    g = .011 if j % 2 == 0 else .007
    # slightly to alternating sides, like a stereo room mic
    if j % 2 == 0:
        add(L, bt, sig, g); add(R, bt, sig, g * .50)
    else:
        add(R, bt, sig, g); add(L, bt, sig, g * .50)

# ── slow, quiet airy bed ──────────────────────────────────────────────────
bed = rng.standard_normal(N).astype(np.float32)
bed = np.convolve(bed, np.ones(80, dtype=np.float32) / 80, mode='same')
mod = 0.65 + 0.35 * np.sin(TAU * 0.043 * np.arange(N) / SR + 0.4)
bed = bed * mod * .050
L += bed
R += np.roll(bed, 1337)

# ── transition whooshes exactly at scene boundaries ──────────────────────
WHOOSHES = [4.0, 14.15, 19.06, 27.04, 36.38, 41.12, 47.66, 57.78, 65.72, 70.96, 77.22, 80.40]
for wi, wt in enumerate(WHOOSHES):
    dur = 0.72
    n = int(dur * SR)
    tt = np.arange(n, dtype=np.float32) / SR
    noise = rng.standard_normal(n).astype(np.float32)
    # gentle band-pass-ish shaping via smoothing and difference
    low = np.convolve(noise, np.ones(33, dtype=np.float32) / 33.0, mode='same')
    band = noise - low
    band = np.convolve(band, np.ones(5, dtype=np.float32) / 5.0, mode='same')
    # swell peaks at the cut, quick airy tail
    env = np.exp(-((tt - .42) / .16) ** 2) + .25 * np.exp(-((tt - .56) / .10) ** 2)
    sig = band * env
    pan = .5 + .25 * np.sin(wi * .9)
    stereo_add(wt - .34, sig * (1 - pan) * .070, sig * pan * .070)

# ── tiny, dry UI ticks on the same timings as the screen interactions ─────
TICKS = [[16.05, 1.0], [18.70, .85], [21.05, 1.0], [21.86, 1.0], [21.99, 1.05],
         [23.98, 1.0], [24.11, 1.05], [28.86, .9], [30.34, 1.0], [32.16, .95], [32.91, 1.0],
         [37.72, .9], [42.92, 1.0], [45.68, .92], [60.55, 1.0]]
for ti, (ct, amp) in enumerate(TICKS):
    n = int(0.075 * SR)
    tt = np.arange(n, dtype=np.float32) / SR
    f = 1700 if ti != 2 else 1550
    env = (1 - np.exp(-tt / .001)) * np.exp(-tt / .016)
    sig = (np.sin(TAU * f * tt) * .8 + np.sin(TAU * f * 1.52 * tt + .3) * .22) * env
    stereo_add(ct - .01, sig * .025 * amp, sig * .025 * amp)

# ── gentle bus finishing: fades, DC removal, soft limiter, peak normalise ─
t = np.arange(N, dtype=np.float32) / SR
fin = raised_cos(t / 1.6)
fout = raised_cos((DUR - t) / 4.6)
master = fin * fout
L = L * master
R = R * master
# remove any DC from the additive layers
L -= np.mean(L); R -= np.mean(R)
# a very soft tanh glue so no spike can ever hit the ceiling hard
peak0 = max(np.max(np.abs(L)), np.max(np.abs(R)))
drive = 1.0 / max(peak0, 1e-6) * 1.15
L = np.tanh(L * drive)
R = np.tanh(R * drive)
peak1 = max(np.max(np.abs(L)), np.max(np.abs(R)))
target = 10 ** (-3.3 / 20)       # -3.3 dBFS (handbook asks peak <= -3 dBFS)
L *= target / peak1
R *= target / peak1
# The raw mix measures about -12 LUFS; leave generous headroom for laptop /
# phone speakers and aim for roughly -16 LUFS (still well above the peak rule).
FINAL_DB = -4.0
L *= 10 ** (FINAL_DB / 20.0)
R *= 10 ** (FINAL_DB / 20.0)
rms = float(np.sqrt(np.mean((L.astype(np.float64) ** 2 + R.astype(np.float64) ** 2) / 2)))
# 16-bit interleaved PCM
pcm = np.empty(N * 2, dtype='<i2')
pcm[0::2] = np.clip(np.round(L * 32767.0), -32768, 32767).astype(np.int16)
pcm[1::2] = np.clip(np.round(R * 32767.0), -32768, 32767).astype(np.int16)
out = ROOT / 'bgm.wav'
with wave.open(str(out), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('wrote', out)
print('duration %.3fs  peak %.4f (%.2f dBFS)  RMS %.5f (%.2f dBFS)' % (
    N / SR, max(np.max(np.abs(L)), np.max(np.abs(R))), 20 * np.log10(max(np.max(np.abs(L)), np.max(np.abs(R)))),
    rms, 20 * np.log10(rms)))
