"""Compose acoustic upgrade/evolve flourishes and three-sweep combat combo cue.

Uses FluidSynth acoustic instruments (Guzheng/Koto, Harp, Celesta, Tubular
Bells, Strings, Taiko) and filtered wind-blade DSP instead of raw sine tones.
Run with: /usr/bin/python3 scripts/compose_feedback.py
"""
from pathlib import Path
import numpy as np
from compose_music import RENDER_SR, bandpass, synth_midi_sfx

rng = np.random.default_rng(81127)


def sfx_combo(song):
    song.program(0, 106, pan=60, vol=104, reverb=54)  # Crisp Pipa accent
    song.program(1, 116, pan=64, vol=116, reverb=62)  # Final Taiko impact
    song.program(2, 115, pan=74, vol=92, reverb=40)   # Sharp wood snap
    for i, at in enumerate([0.0, 0.24, 0.48]):
        song.note(0, [69, 74, 81][i], at * 2.0, 0.28, 92 + i * 8)
        song.note(2, 74 + i * 3, (at + 0.03) * 2.0, 0.1, 82 + i * 6)
    song.note(1, 40, 0.66 * 2.0, 0.65, 118)


def combo_wind(n):
    t = np.arange(n) / RENDER_SR
    out = np.zeros((n, 2))
    for i, at in enumerate([0.0, 0.24, 0.48]):
        s = int(at * RENDER_SR)
        m = int(0.22 * RENDER_SR)
        if s + m > n:
            m = n - s
        lt = np.arange(m) / RENDER_SR
        env = np.sin(np.pi * lt / 0.22) ** 1.8
        lo, hi = 700 + i * 220, 3400 + i * 600
        w = bandpass(rng.normal(size=m), lo, hi) * env * 0.32
        pan = -0.35 + i * 0.35
        out[s:s + m, 0] += w * (1 - pan * 0.4)
        out[s:s + m, 1] += w * (1 + pan * 0.4)
    return out


def sfx_upgrade(song):
    song.program(0, 107, pan=50, vol=108, reverb=82)  # Guzheng ascending flourish
    song.program(1, 8, pan=76, vol=102, reverb=88)    # Celesta sparkle
    song.program(2, 48, pan=64, vol=72, reverb=88)    # Warm Strings bloom
    song.gliss(0, [67, 71, 74, 79, 83, 86], 0.08, 0.48, 100)
    for i, p in enumerate([74, 79, 86]):
        song.note(1, p, 0.14 + i * 0.24, 0.7, 90 + i * 6)
    for p in [62, 67, 71]:
        song.note(2, p, 0.55, 1.8, 74)


def sfx_evolve(song):
    song.program(0, 107, pan=44, vol=110, reverb=86)  # Guzheng grand cascade
    song.program(1, 46, pan=84, vol=104, reverb=86)   # Harp harmonic shimmer
    song.program(2, 14, pan=64, vol=96, reverb=92)    # Temple Tubular Bell
    song.program(3, 48, pan=64, vol=86, reverb=92)    # Swelling Strings
    song.program(4, 116, pan=64, vol=94, reverb=78)   # Deep Ceremonial Drum
    song.note(4, 43, 0.0, 0.7, 94)
    song.gliss(0, [62, 66, 69, 74, 78, 81, 86], 0.06, 0.65, 106)
    song.gliss(1, [74, 78, 81, 86, 90], 0.45, 0.55, 96)
    song.note(2, 74, 0.55, 2.2, 92)
    song.note(2, 81, 0.95, 2.0, 86)
    for p in [50, 62, 69, 74, 78]:
        song.note(3, p, 0.5, 2.6, 84)


if __name__ == "__main__":
    synth_midi_sfx("combo", 1.10, sfx_combo, combo_wind)
    synth_midi_sfx("upgrade", 1.48, sfx_upgrade)
    synth_midi_sfx("evolve", 1.95, sfx_evolve)
    print("Composed acoustic upgrade/evolve flourishes and three-sweep combo cue")
