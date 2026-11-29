"""Generate two crisp, punchy organic combat cues (hit crunch & pack clear).

Run with: /usr/bin/python3 scripts/compose-combat-cues.py
"""
import numpy as np
from compose_music import RENDER_SR, bandpass, synth_dsp_sfx, synth_midi_sfx

rng = np.random.default_rng(93823)


def fx_crunch(n):
    t = np.arange(n) / RENDER_SR
    body = np.sin(2 * np.pi * (165 * t - 260 * t * t)) * np.exp(-44 * t) * 0.55
    snap = bandpass(rng.normal(size=n), 950, 4600) * np.exp(-62 * t) * 0.45
    atk = np.minimum(1.0, t * 1800)
    s = (body + snap) * atk
    return np.column_stack([s, s])


def sfx_pack_clear(song):
    song.program(0, 116, pan=64, vol=110, reverb=64)  # Taiko punch
    song.program(1, 8, pan=68, vol=98, reverb=78)     # Celesta clear ring
    song.note(0, 45, 0.0, 0.25, 108)
    for i, p in enumerate([74, 81, 86]):
        song.note(1, p, 0.03 + i * 0.055, 0.35, 84 + i * 6)


if __name__ == "__main__":
    synth_dsp_sfx("crunch", 0.12, fx_crunch)
    synth_midi_sfx("pack-clear", 0.32, sfx_pack_clear)
    print("Composed crisp organic combat cues")
