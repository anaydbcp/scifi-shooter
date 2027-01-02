"""Builds public/sounds from CC0 recordings. Needs macOS (afconvert) and numpy.
   python3 -I tools/build-sounds.py <folder of unpacked downloads> public/sounds
The source folder holds one subfolder per pack (names in PACKS). Every layer is trimmed, mixed, levelled to the
same short-term loudness, then written as AAC in .m4a, which Chrome, Firefox and Safari all decode.
All sources are CC0 1.0. PACKS maps each subfolder to its page."""
import glob, os, subprocess, sys, tempfile, wave
import numpy as np
PACKS = {
  'scifi': 'https://opengameart.org/content/sci-fi-sounds', 'interface': 'https://opengameart.org/content/interface-sounds',
  'rpg': 'https://opengameart.org/content/50-rpg-sound-effects', 'digital': 'https://opengameart.org/content/63-digital-sound-effects-lasers-phasers-space-etc',
  'scififx': 'https://opengameart.org/content/50-cc0-sci-fi-sfx', 'bang': 'https://opengameart.org/content/25-cc0-bang-firework-sfx',
  'sfx100': 'https://opengameart.org/content/100-cc0-sfx', 'sfx100v2': 'https://opengameart.org/content/100-cc0-sfx-2', 'metalwood': 'https://opengameart.org/content/100-cc0-metal-and-wood-sfx',
  # Single files, saved into loose/ as: shotguncock_0.wav -> cock, assaultriflereload1_0.wav -> rifle1, heartbeat_fast_0.wav -> heartfast, SFX SCI FI Hum.mp3 -> hum, b423b42.wav -> load1
  'loose/cock, loose/rifle1': 'https://opengameart.org/content/gun-reload-sounds', 'loose/heartfast': 'https://opengameart.org/content/heartbeat-sounds',
  'loose/hum': 'https://opengameart.org/content/sci-fi-ambience-sfx', 'loose/load1': 'https://opengameart.org/content/loading-screen-loop',
}
R = 44100; SRC, OUT = map(os.path.abspath, sys.argv[1:3]); TMP = tempfile.mkdtemp(); rng = np.random.default_rng(7); cache = {}

def read(name, stereo=False, trim=True):
    key = (name, stereo, trim)
    if key not in cache:
        pack, file = name.split('/'); hit = [p for p in glob.glob(f'{SRC}/{pack}/**/{file}.*', recursive=True) if p.endswith(('.ogg', '.mp3', '.wav'))][0]; t = f'{TMP}/in.wav'
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{R}', *(['-c', '2'] if stereo else ['-c', '1', '--mix']), hit, t], check=True)
        with wave.open(t) as w: x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
        if stereo: x = x.reshape(-1, 2).T
        elif trim: i = np.where(abs(x) > abs(x).max() * .006)[0]; x = x[max(0, i[0] - 20):i[-1]]
        cache[key] = x / abs(x).max()
    return cache[key].copy()
def band(x, lo=0, hi=0, n=2):  # gentle filters, done on the spectrum
    f = np.fft.rfftfreq(x.shape[-1] + 4096, 1 / R); h = np.ones(len(f))
    if lo: h = h / np.sqrt(1 + (lo / np.maximum(f, 1)) ** (2 * n))
    if hi: h = h / np.sqrt(1 + (f / hi) ** (2 * n))
    return np.fft.irfft(np.fft.rfft(x, x.shape[-1] + 4096) * h, x.shape[-1] + 4096)[..., :x.shape[-1]]
def speed(x, a, b=None): p = np.cumsum(np.linspace(a, a if b is None else b, int(len(x) / min(a, b or a)) + 1)); p = p[p < len(x) - 1]; return np.interp(p, np.arange(len(x)), x)
def L(name, v=1, t=0, rate=1, to=None, lo=0, hi=0, start=0, len=None, fade=.02, rise=0):
    x = read(name); x = x[int(start * R):]; x = x[:int(len * R)] if len else x; x = speed(x, rate, to) if rate != 1 or to else x; x = band(x, lo, hi) if lo or hi else x
    n = min(x.size, int(fade * R)); x[-n:] *= np.linspace(1, 0, n) ** 2
    if rise: n = int(rise * R); x[:n] *= np.linspace(0, 1, n)[:x.size]
    return v * x / abs(x).max(), t
def mix(*layers, hall=0, tail=.5, size=None):
    n = max(int(t * R) + x.size for x, t in layers); y = np.zeros(n + (int(tail * R) if hall else 0))
    for x, t in layers: i = int(t * R); y[i:i + x.size] += x
    if hall: m = int(tail * R); ir = band(rng.standard_normal(m) * np.exp(-np.arange(m) / m * 6.5), 180, 3800); ir[:int(.012 * R)] = 0; ir /= np.sqrt((ir ** 2).sum()); N = y.size + m; wet = np.fft.irfft(np.fft.rfft(y, N) * np.fft.rfft(ir, N), N)[:y.size]; y += hall * wet
    if size: y = y[:int(size * R)]; k = min(y.size, int(.12 * R)); y[-k:] *= np.linspace(1, 0, k) ** 2
    return y
def punch(x):  # loudest 80 ms as an ear (or a laptop speaker) hears it: lows count for less
    f = np.fft.rfftfreq(x.size, 1 / R); w = 1 / np.sqrt(1 + (140 / np.maximum(f, 1)) ** 4) * (1 + .6 / (1 + (1800 / np.maximum(f, 1)) ** 2)); y = np.fft.irfft(np.fft.rfft(x) * w, x.size); n = min(x.size, int(.08 * R)); c = np.cumsum(np.r_[0, y * y]); return np.sqrt((c[n:] - c[:-n]).max() / n) + 1e-9
def level(x, rms=.2): x = x - x.mean(); x = x * rms / punch(x); k = .6; a = abs(x); return np.where(a > k, np.sign(x) * (k + .28 * np.tanh((a - k) / .28)), x)
def save(name, x, rate=80000):
    x = np.atleast_2d(x); t = f'{TMP}/out.wav'
    with wave.open(t, 'w') as w: w.setnchannels(x.shape[0]); w.setsampwidth(2); w.setframerate(R); w.writeframes((np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes())
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', str(rate), '-q', '127', '--no-filler', t, f'{OUT}/{name}.m4a'], check=True)
def loop(x, over):  # crossfades the end into the start, then adds .15 s either side so decoder delay cannot open the seam
    n = int(over * R); x = np.atleast_2d(x); r = np.sin(np.linspace(0, np.pi / 2, n)) if n else 0; y = x[:, :x.shape[1] - n].copy()
    if n: y[:, :n] = y[:, :n] * r + x[:, -n:] * r[::-1]
    p = int(.15 * R); print('  loop', y.shape[1] / R); return np.concatenate([y[:, -p:], y, y[:, :p]], 1)

S = {}
# Weapons: a Kenney laser for the sci-fi front, a recorded bang for weight, and a hall tail for the sniper.
for i, (a, b, c) in enumerate([('000', '04', '01'), ('003', '06', '05'), ('004', '09', '04')], 1): S[f'sniper{i}'] = mix(L(f'scifi/laserLarge_{a}', 1, lo=50), L(f'bang/bang_{b}', .8, lo=70), L(f'bang/cannon_{c}', .45), L('scifi/laserRetro_003', .28, rate=1.1, to=.5), hall=.5, tail=.9, size=1.25)
for i, (a, b, c) in enumerate([('000', '001', '01'), ('002', '004', '02'), ('000', '002', '03'), ('001', '001', '02')], 1): S[f'pistol{i}'] = mix(L(f'scifi/laserRetro_{a}', .75, rate=1.15 + i * .03, lo=90), L(f'scifi/laserSmall_{b}', .35, lo=200), L(f'bang/shot_{c}', .8, lo=80), hall=.22, tail=.3, size=.42)
S['bolt'] = mix(L('loose/cock', .9), L('sfx100v2/sfx100v2_air_03', .3, t=.06, rate=.8, lo=900), L('metalwood/metal_hit_01', .4, t=.3), size=.55)
S['charge'] = mix(L('digital/phaserUp3', .7, rate=.7, to=1.1, hi=4500), L('scififx/misc_08', .18, t=.12))
S['magout'] = mix(L('metalwood/tools_07', .7), L('metalwood/metal_open_01', .5, t=.03), size=.34)
S['magin'] = mix(L('metalwood/metal_close_01', 1), L('sfx100/switch_02', .6, t=.05), size=.36)
S['latch'] = mix(L('rpg/metalLatch', 1), L('sfx100/switch_01', .5, t=.02))
S['rack'] = mix(L('loose/rifle1', 1, start=1.12), size=.32)
S['draw1'] = mix(L('rpg/cloth2', .5, lo=150), L('metalwood/tools_08', .5, t=.06), L('digital/phaserUp4', .22, t=.1, hi=5000), size=.42)
S['draw2'] = mix(L('rpg/cloth4', .5, lo=150, rate=1.2), L('sfx100v2/sfx100v2_metal_02', .5, t=.04), size=.3)
S['empty'] = mix(L('sfx100/switch_02', .8, rate=1.3, lo=300), L('interface/toggle_004', .3, t=.01))
# Hits and damage.
S['hit'] = mix(L('interface/tick_004', .9), L('interface/select_008', .5), L('sfx100/hit_02', .5, len=.07), size=.12)
S['head'] = mix(L('interface/tick_004', .7, rate=1.25), L('sfx100/hit_02', .5, len=.07), L('interface/confirmation_003', .7, t=.02), L('interface/glass_004', .15, t=.02), size=.34)
S['kill'] = mix(L('interface/confirmation_002', .7), L('sfx100/metal_07', .45, lo=90), L('scifi/impactMetal_002', .5), size=.55)
S['hurt1'] = mix(L('sfx100/hit_03', .9, hi=2500), L('scifi/impactMetal_002', .7)); S['hurt2'] = mix(L('sfx100/hit_04', .9, hi=2500), L('sfx100v2/sfx100v2_hit_02', .7)); S['hurt3'] = mix(L('sfx100v2/sfx100v2_hit_01', .9, hi=2500), L('scifi/impactMetal_004', .6))
S['die1'] = mix(L('digital/phaserDown2', .6, rate=1, to=.6, hi=4000), L('sfx100/hit_04', .8), L('sfx100v2/sfx100v2_wood_hit_02', .6, t=.28), size=.6); S['die2'] = mix(L('digital/phaserDown1', .6, rate=.9, to=.55, hi=4000), L('sfx100/hit_03', .8), L('sfx100v2/sfx100v2_wood_hit_01', .6, t=.3), size=.65)
# Shots landing on metal, and shots passing close.
for i, (a, b) in enumerate([('metalwood/metal_hit_02', '001'), ('metalwood/metal_hit_05', '002'), ('sfx100/metal_02', '001'), ('sfx100/metal_11', '002')], 1): S[f'impact{i}'] = mix(L(a, .9), L(f'scifi/laserSmall_{b}', .3, rate=1.3), L('sfx100/metal_10', .35), hall=.2, tail=.25, size=.4)
for i, (a, b, c) in enumerate([(2.3, .8, .05), (2.7, 1, .12), (1.9, .7, .2)], 1): S[f'whiz{i}'] = mix(L('sfx100v2/sfx100v2_air_02', 1, rate=a, to=b, start=c, len=.36, lo=700, fade=.16, rise=.05), L('digital/phaserDown3', .3, rate=a, to=b, lo=300, fade=.12, rise=.03), size=.34)
# Moving about: recorded footsteps with a little deck plate under them.
for i, (a, b) in enumerate([('00', '01'), ('01', '05'), ('02', '04'), ('07', '01'), ('08', '05'), ('06', '04')], 1): S[f'step{i}'] = mix(L(f'rpg/footstep{a}', 1), L(f'metalwood/metal_sheet_{b}', .2, rate=.8, hi=2600), L('scifi/impactMetal_002', .25), size=.22)
S['jump'] = mix(L('rpg/cloth4', .8, lo=120), L('sfx100v2/sfx100v2_air_03', .25, rate=.8, hi=4000), L('rpg/footstep07', .5), size=.26)
S['land1'] = mix(L('rpg/footstep03', .9), L('metalwood/metal_slam_01', .7), size=.36); S['land2'] = mix(L('rpg/footstep01', .9), L('sfx100/metal_08', .6), size=.38)
S['dash'] = mix(L('sfx100v2/sfx100v2_air_03', 1, rate=.9, to=1.7, lo=250, len=.3), L('digital/phaserUp4', .22, rate=1.4, hi=5200, len=.2), L('rpg/cloth1', .3, lo=200), size=.34)
S['lift'] = mix(L('digital/phaserUp3', .8, rate=.9, to=1.3, hi=5000), L('sfx100v2/sfx100v2_air_03', .7, rate=.6, to=1.1), L('scifi/forceField_002', .4, len=.4), hall=.2, tail=.3, size=.7)
S['fell'] = mix(L('sfx100v2/sfx100v2_air_02', 1, rate=.9, to=.4, len=.9, fade=.5), L('digital/phaserDown3', .35, rate=.6, hi=3000), hall=.3, tail=.5, size=1.1)
S['take'] = mix(L('interface/confirmation_004', .7), L('scifi/forceField_002', .5), size=.6)
# Menus and match events.
S['click'] = mix(L('interface/toggle_001', .8), L('interface/select_007', .4)); S['hover'] = mix(L('interface/select_007', .7, rate=1.5), L('interface/tick_002', .3))
S['open'] = mix(L('interface/maximize_008', .8), L('interface/open_001', .25, hi=6000)); S['close'] = mix(L('interface/minimize_008', .8), L('interface/close_001', .25, hi=6000))
S['scopein'] = mix(L('interface/maximize_009', .5, hi=3500), L('sfx100/switch_01', .6)); S['scopeout'] = mix(L('interface/minimize_009', .5, hi=3500), L('sfx100/switch_01', .5, rate=.85))
S['respawn'] = mix(L('scififx/teleport_01', .8, rate=.5, to=.9), L('scifi/forceField_001', .6, t=.18), L('interface/confirmation_001', .25, t=.3), hall=.3, tail=.4, size=.95)
S['medal'] = mix(L('interface/confirmation_001', .8), L('interface/glass_001', .35, t=.03, rate=.825), size=.4); S['warn'] = mix(L('scififx/beep_03', .8, rate=.8), L('interface/select_005', .5), size=.22)
# The far side of the station: real doors, pumps and plates heard through walls.
for i, l in enumerate([[L('metalwood/metal_slam_01', 1, rate=.6), L('sfx100/metal_08', .6, rate=.6, t=.5)], [L('sfx100v2/sfx100v2_air_01', 1, rate=.6, len=1.2, fade=.8)], [L('scififx/rocket_01', 1, rate=.8)], [L('sfx100/metal_12', 1, rate=.7), L('scifi/impactMetal_001', .6, t=.9)]], 1): S[f'far{i}'] = band(mix(*l, hall=1.6, tail=1.6, size=2.8), 60, 750)
# Knives. Last in the list, so the hall tails of everything above stay as they were.
for i, (a, r) in enumerate([('knifeSlice', 1.1), ('knifeSlice2', 1.1), ('knifeSlice', 1.3)], 1): S[f'slash{i}'] = mix(L('sfx100v2/sfx100v2_air_03', 1, rate=1.5, to=2.3, lo=500, len=.2), L(f'rpg/{a}', .5, t=.02, rate=r, lo=700), size=.28)
S['parry'] = mix(L('rpg/drawKnife2', 1, rate=1.35, lo=400), size=.26)
for i, a in enumerate(['002', '004'], 1): S[f'clash{i}'] = mix(L(f'scifi/impactMetal_{a}', .7, rate=1.5), L('metalwood/metal_hit_05', .9, rate=1.5, lo=500), L('rpg/drawKnife3', .5, t=.02, rate=1.5, lo=900), hall=.3, tail=.35, size=.55)
for i, a in enumerate(['hit_03', 'hit_04'], 1): S[f'cut{i}'] = mix(L(f'sfx100/{a}', 1, rate=1.2), L('rpg/knifeSlice', .6, lo=500), size=.26)
# The guns out of crates. The SMG fires 12 times a second, so each shot is short, dry and light; the shotgun is two bangs and a cannon at once.
for i, (a, b, c) in enumerate([('000', '000', '01'), ('001', '003', '02'), ('002', '001', '03'), ('003', '002', '01'), ('004', '004', '02')], 1): S[f'smg{i}'] = mix(L(f'scifi/laserSmall_{a}', .55, rate=1.25 + i * .02, lo=220, len=.12), L(f'bang/shot_{c}', .9, rate=1.18, lo=110, len=.14), L(f'scifi/laserRetro_{b}', .3, rate=1.5, lo=300, len=.1), hall=.1, tail=.12, size=.2)
for i, (a, b, c) in enumerate([('04', '01', '01'), ('06', '02', '04'), ('09', '03', '05')], 1): S[f'shotgun{i}'] = mix(L(f'bang/bang_{a}', 1, lo=60, rate=.9), L(f'bang/shot_{b}', .7, t=.008, rate=.8, lo=70), L(f'bang/cannon_{c}', .55, rate=1.15), L('scifi/laserRetro_001', .3, rate=.8, to=.5, lo=120, len=.2), hall=.4, tail=.6, size=.8)
S['pump'] = mix(L('loose/cock', 1), L('metalwood/metal_close_01', .35, t=.16, rate=1.2), size=.42)
S['shell'] = mix(L('metalwood/metal_close_01', .8, rate=1.4), L('sfx100/switch_02', .6, t=.02), size=.2)
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(f'{OUT}/*.m4a'): os.remove(f)
for k, x in S.items(): save(k, level(x))
beat = level(mix(L('loose/heartfast', 1, len=.44, fade=.08))); save('heart', loop(np.r_[beat, np.zeros(int(.94 * R) - beat.size)], 0))
# Station hum: low engine, fans and an airy pad. Left and right read from different places so it is wide.
def bed(shift):
    def part(n, v, lo=0, hi=0): x = read(n, trim=False); x = np.tile(x, int(40 * R / x.size) + 2)[int(shift * R):][:int(17 * R)]; x = band(x, lo, hi); return v * x / np.sqrt((x ** 2).mean())
    return part('scifi/spaceEngineLow_000', .5, 60, 500) + part('loose/hum', .5, 35, 300) + part('sfx100v2/sfx100v2_loop_machine_01', .6, 80, 900) + part('sfx100v2/sfx100v2_loop_ambient_04', .22, 200, 1600)
b = loop(np.stack([bed(0), bed(3.7)]), 1.5); save('hum', b / abs(b).max() * .6, 96000)
m = band(read('loose/load1', stereo=True), 55, 6500, 1); save('music', loop(m / abs(m).max() * .7, 0), 112000)
print(len(S) + 3, 'files', round(sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.m4a')) / 1024), 'KB')
