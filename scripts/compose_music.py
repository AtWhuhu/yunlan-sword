"""Compose original looping pentatonic music and sound effects. No external samples.

Run with Python 3 + numpy + ffmpeg. All musical phrases and synthesis are original.
"""
from pathlib import Path
import math
import subprocess
import wave
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "assets"
SR = 22050
RNG = np.random.default_rng(17339)


def envelope(t, duration, attack=.04, release=.18):
    return np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, duration - t) / release)


def note(midi, duration, instrument="flute"):
    t = np.arange(round(SR * duration)) / SR
    hz = 440 * 2 ** ((midi - 69) / 12)
    if instrument == "pluck":
        phase = 2 * np.pi * hz * t
        signal = (np.sin(phase) + .35 * np.sin(phase * 2) + .14 * np.sin(phase * 3)) * np.exp(-t * 4)
        return signal * envelope(t, duration, .008, .2)
    if instrument == "pad":
        signal = np.sin(2 * np.pi * hz * t) + .25 * np.sin(2 * np.pi * hz * 1.002 * t)
        return signal * envelope(t, duration, .55, .6) * .35
    if instrument == "bass":
        return np.sin(2 * np.pi * hz * t) * envelope(t, duration, .025, .2) * np.exp(-t * 1.2)
    phase = 2 * np.pi * hz * t + .016 * hz * np.sin(t * 2 * np.pi * 4.6) / 4.6
    return (np.sin(phase) + .13 * np.sin(phase * 2) + .035 * RNG.normal(size=len(t))) * envelope(t, duration, .09, .25) * .7


def add(track, signal, at, gain=.2, pan=0, echo=True):
    start = round(at * SR)
    def mix(data, offset, strength):
        ids = (np.arange(len(data)) + offset) % len(track)
        track[ids, 0] += data * strength * (1 - pan * .35)
        track[ids, 1] += data * strength * (1 + pan * .35)
    mix(signal, start, gain)
    if echo:
        mix(signal, start + int(SR * .23), gain * .16)
        mix(signal, start + int(SR * .46), gain * .07)


def save(name, data, loop=False):
    peak = np.max(np.abs(data))
    data = data * min(.78 / max(peak, .001), 1.8)
    data = np.tanh(data) * .8
    if not loop:
        fade = np.minimum(1, np.arange(len(data))[::-1] / 350)[:, None]
        data *= fade
    wav = ROOT / (name + ".wav")
    with wave.open(str(wav), "wb") as stream:
        stream.setnchannels(2)
        stream.setsampwidth(2)
        stream.setframerate(SR)
        stream.writeframes((data * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "5", str(ROOT / (name + ".mp3"))], check=True)
    wav.unlink()


def compose(name, bpm, root, drive=0):
    beat = 60 / bpm
    length = 64 * beat
    track = np.zeros((round(length * SR), 2), dtype=np.float64)
    roots = [0, 5, 9, 7, 0, 5, 2, 7, 0, 9, 5, 7, 5, 2, 7, 0]
    phrases = [[0, 4, 7, 9, 7, 4, 2, 0], [4, 7, 9, 12, 9, 7, 4, 2], [7, 9, 7, 4, 2, 4, 0, -3], [0, 2, 4, 7, 4, 2, 0, -3]]
    for bar, chord in enumerate(roots):
        at = bar * beat * 4
        for interval in [0, 7, 12]:
            add(track, note(root - 12 + chord + interval, beat * 4.2, "pad"), at, .07, (interval - 6) / 9)
        for k in range(8):
            pitch = root + chord + [0, 7, 12, 16, 12, 7, 14, 7][k]
            add(track, note(pitch, beat * 1.4, "pluck"), at + k * beat / 2, .115 if drive else .09, (-1) ** k * .65)
        phrase = phrases[(bar // 2 + (1 if name == "forest" else 0)) % 4]
        if bar % 4 != 3:
            for k in range(4):
                pitch = root + 12 + phrase[k + (bar % 2) * 4]
                if drive and k % 2: pitch += 12
                add(track, note(pitch, beat * (1.2 if k % 2 == 0 else .7)), at + k * beat, .09, .15)
        for k in [0, 2]:
            add(track, note(root - 24 + chord, beat * 1.8, "bass"), at + k * beat, .13, echo=False)
        if drive:
            for k in range(4):
                t = np.arange(int(SR * .18)) / SR
                drum = np.sin(2 * np.pi * (72 * t - 35 * t * t)) * np.exp(-t * 22)
                if k % 2: drum += RNG.normal(size=len(t)) * np.exp(-t * 35) * .2
                add(track, drum, at + k * beat, .14 * drive, echo=False)
    # Very quiet continuous air, with a circular filter to avoid seam discontinuities.
    noise = RNG.normal(size=len(track))
    noise = sum(np.roll(noise, k) for k in range(18)) / 18
    track[:, 0] += noise * .007
    track[:, 1] += np.roll(noise, 450) * .007
    save("music-" + name, track, True)


for config in [("camp", 76, 60, 0), ("mountain", 88, 62, 0), ("forest", 82, 57, 0), ("battle", 110, 57, .6), ("boss", 124, 55, 1)]:
    compose(*config)

for name in ["swing", "impact", "skill", "loot", "hurt", "craft", "victory", "heal", "dodge"]:
    duration = {"victory": 1.5, "skill": .65, "craft": .8, "loot": .5}.get(name, .28)
    track = np.zeros((int(SR * duration), 2)); t = np.arange(len(track)) / SR
    if name in ["swing", "dodge"]:
        s = RNG.normal(size=len(t)) * np.sin(np.pi * t / duration) ** 2 * np.exp(-t * 12) * .18
        add(track, s, 0, .6, echo=False)
    elif name in ["impact", "hurt", "skill"]:
        frequency = 100 if name == "impact" else 72 if name == "hurt" else 180
        s = (np.sin(2 * np.pi * frequency * t * np.exp(-t * 2)) + RNG.normal(size=len(t)) * .2) * np.exp(-t * (20 if name != "skill" else 8))
        add(track, s, 0, .25, echo=False)
        if name == "skill": add(track, note(81, .5, "pluck"), .04, .17)
    else:
        pitches = [72, 76, 79, 84] if name == "victory" else [76, 83, 88] if name == "loot" else [64, 71, 76]
        for i, pitch in enumerate(pitches): add(track, note(pitch, duration * .6, "pluck"), i * duration * .12, .16)
    save("sfx-" + name, track)
print("Composed five original music loops and nine sound effects")
