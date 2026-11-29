"""Compose original looping Chinese Xianxia music and organic sound effects.

Uses FluidSynth with FluidR3_GM SoundFont for real acoustic East Asian and
orchestral instruments (Guzheng/Koto, Pipa/Shamisen, Xiao/Shakuhachi,
Dizi/Pan Flute, Harp, Erhu-style Fiddle, Strings, Taiko, Timpani, Woodblock,
Tubular Bells), plus studio hall mastering and mathematically seamless looping.

Run with: /usr/bin/python3 scripts/compose_music.py
Requires: fluidsynth, fluid-soundfont-gm, ffmpeg, numpy, scipy.
"""
from pathlib import Path
import math
import struct
import subprocess
import tempfile
import wave
import numpy as np
from scipy.signal import butter, filtfilt

ROOT = Path(__file__).resolve().parents[1] / "assets"
SF2_CANDIDATES = [
    Path("/usr/share/sounds/sf2/FluidR3_GM.sf2"),
    Path("/usr/share/sounds/sf2/default-GM.sf2"),
    Path("/usr/share/sounds/sf2/TimGM6mb.sf2"),
]
SF2 = next((p for p in SF2_CANDIDATES if p.exists()), None)
RENDER_SR = 44100
MP3_SR = 32000


# ---------------------------------------------------------------------------
# Minimal Standard MIDI File (Format 1) Writer with Expressive Controls
# ---------------------------------------------------------------------------
def _vlq(n: int) -> bytes:
    n = max(0, int(n))
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(out))


class MidiSong:
    def __init__(self, bpm: float, ppq: int = 480):
        self.bpm = bpm
        self.ppq = ppq
        self.events = []  # (tick, order, bytes)
        self.notes = []   # (ch, pitch, t0, t1, vel)

    def tick(self, beat: float) -> int:
        return max(0, round(beat * self.ppq))

    def program(self, ch: int, prog: int, pan: int = 64, vol: int = 100, reverb: int = 64, chorus: int = 24):
        if ch != 9:
            self.events.append((0, 0, bytes([0xC0 | ch, prog & 0x7F])))
        self.events.append((0, 1, bytes([0xB0 | ch, 10, max(0, min(127, pan))])))
        self.events.append((0, 1, bytes([0xB0 | ch, 7, max(0, min(127, vol))])))
        self.events.append((0, 1, bytes([0xB0 | ch, 91, max(0, min(127, reverb))])))
        self.events.append((0, 1, bytes([0xB0 | ch, 93, max(0, min(127, chorus))])))
        self.events.append((0, 1, bytes([0xB0 | ch, 11, 115])))

    def cc(self, ch: int, beat: float, controller: int, value: int):
        self.events.append((self.tick(beat), 2, bytes([0xB0 | ch, controller & 0x7F, max(0, min(127, int(value)))])))

    def bend(self, ch: int, beat: float, semitones: float):
        # Standard GM pitch bend range is +/- 2 semitones
        val = max(0, min(16383, int(round(8192 + (semitones / 2.0) * 8192))))
        self.events.append((self.tick(beat), 3, bytes([0xE0 | ch, val & 0x7F, (val >> 7) & 0x7F])))

    def note(self, ch: int, pitch: int, beat: float, dur: float, vel: int = 85):
        p = max(12, min(115, int(pitch)))
        v = max(1, min(127, int(vel)))
        t0 = self.tick(beat)
        t1 = max(t0 + 12, self.tick(beat + dur))
        self.notes.append((ch, p, t0, t1, v))

    def expressive_note(self, ch: int, pitch: int, beat: float, dur: float, vel: int = 85, slide: float = 0.0, vib: float = 0.0):
        """Play a wind/bowed note with subtle Chinese pitch-slide grace and vibrato."""
        self.note(ch, pitch, beat, dur, vel)
        if abs(slide) > 0.01:
            steps = 6
            slide_len = min(0.18, dur * 0.25)
            for s in range(steps + 1):
                frac = s / steps
                cur = slide * (1.0 - frac) ** 2
                self.bend(ch, beat + frac * slide_len, cur)
        else:
            self.bend(ch, beat, 0.0)
        if vib > 0.01 and dur >= 0.75:
            # Gentle delayed vibrato on sustained notes
            start = beat + min(0.28, dur * 0.3)
            end = beat + dur - 0.05
            steps = max(4, int((end - start) * 14))
            for s in range(steps):
                t = start + (end - start) * s / steps
                env = min(1.0, s / max(1, steps * 0.35))
                self.bend(ch, t, math.sin(s * 1.15) * vib * env)
            self.bend(ch, end, 0.0)

    def gliss(self, ch: int, pitches, beat: float, span: float = 0.28, vel: int = 72):
        """Guzheng / Harp pentatonic glissando flourish."""
        n = len(pitches)
        for i, p in enumerate(pitches):
            t = beat + (span * i / max(1, n))
            self.note(ch, p, t, max(0.45, span * 2.2), int(vel * (0.75 + 0.25 * (i / max(1, n - 1)))))

    def compiled_events(self):
        """Resolve same-channel/same-pitch overlaps so an earlier note-off never
        cuts short a retriggered pitch; note-offs sort before note-ons at the same tick."""
        by_key = {}
        for ch, p, t0, t1, v in self.notes:
            by_key.setdefault((ch, p), []).append([t0, t1, v])
        events = list(self.events)
        for (ch, p), spans in by_key.items():
            spans.sort(key=lambda s: (s[0], s[1]))
            resolved = []
            for t0, t1, v in spans:
                if resolved and resolved[-1][0] == t0:
                    # Merge simultaneous duplicate triggers on same (ch, pitch)
                    resolved[-1][1] = max(resolved[-1][1], t1)
                    resolved[-1][2] = max(resolved[-1][2], v)
                    continue
                if resolved and resolved[-1][1] > t0:
                    # Truncate previous note cleanly right before retrigger
                    resolved[-1][1] = t0
                resolved.append([t0, t1, v])
            for t0, t1, v in resolved:
                if t1 <= t0:
                    continue
                events.append((t0, 5, bytes([0x90 | ch, p, v])))
                events.append((t1, 4, bytes([0x80 | ch, p, 0])))
        events.sort(key=lambda e: (e[0], e[1]))
        return events

    def write(self, path: Path, total_beats: float):
        tempo_us = round(60_000_000 / self.bpm)
        # Track 0: tempo meta track
        t0 = bytearray()
        t0 += _vlq(0) + bytes([0xFF, 0x51, 0x03, (tempo_us >> 16) & 0xFF, (tempo_us >> 8) & 0xFF, tempo_us & 0xFF])
        t0 += _vlq(0) + bytes([0xFF, 0x2F, 0x00])

        # Track 1: all channel events sorted cleanly (note-offs before note-ons at same tick)
        events = self.compiled_events()
        t1 = bytearray()
        last_tick = 0
        for tick, _, msg in events:
            t1 += _vlq(tick - last_tick) + msg
            last_tick = tick
        end_tick = max(last_tick, self.tick(total_beats))
        t1 += _vlq(end_tick - last_tick) + bytes([0xFF, 0x2F, 0x00])

        with open(path, "wb") as f:
            f.write(b"MThd" + struct.pack(">IHHH", 6, 1, 2, self.ppq))
            for trk in (t0, t1):
                f.write(b"MTrk" + struct.pack(">I", len(trk)) + trk)


# ---------------------------------------------------------------------------
# Rendering, Seamless Loop Folding & Acoustic Mastering
# ---------------------------------------------------------------------------
def render_midi(midi_path: Path, wav_path: Path, gain: float = 0.72):
    if SF2 is None:
        raise RuntimeError("No SoundFont (.sf2) found in /usr/share/sounds/sf2/")
    subprocess.run(
        [
            "fluidsynth",
            "-ni",
            "-q",
            "-g",
            str(gain),
            "-R",
            "1",
            "-C",
            "1",
            "-o",
            "synth.reverb.room-size=0.72",
            "-o",
            "synth.reverb.damp=0.35",
            "-o",
            "synth.reverb.width=0.9",
            "-o",
            "synth.reverb.level=0.58",
            "-r",
            str(RENDER_SR),
            "-F",
            str(wav_path),
            str(SF2),
            str(midi_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def load_wav(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        ch = w.getnchannels()
        frames = w.readframes(w.getnframes())
    data = np.frombuffer(frames, dtype="<i2").astype(np.float64) / 32768.0
    if ch == 2:
        return data.reshape(-1, 2)
    return np.column_stack([data, data])


def highpass_stereo(data: np.ndarray, sr: int = RENDER_SR) -> np.ndarray:
    b, a = butter(2, 32.0 / (sr / 2.0), btype="highpass")
    return filtfilt(b, a, data, axis=0)


def measure_mp3_seam(mp3_path: Path) -> float:
    """Decode the exported MP3 and return the max stereo jump across the loop wrap."""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = Path(tf.name)
    try:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp3_path), str(wav_path)], check=True)
        pcm = load_wav(wav_path)
        return float(np.max(np.abs(pcm[0] - pcm[-1])))
    finally:
        wav_path.unlink(missing_ok=True)


def master_and_save_mp3(
    name: str,
    data: np.ndarray,
    sr: int = RENDER_SR,
    bitrate: str = "64k",
    target_rms: float = 0.145,
    loop: bool = True,
    prefiltered: bool = False,
):
    if not prefiltered:
        data = highpass_stereo(data, sr)

    # Gentle warm stereo widening (12%) for lush acoustic air
    mid = 0.5 * (data[:, 0] + data[:, 1])
    side = 0.5 * (data[:, 0] - data[:, 1])
    data = np.column_stack([mid + side * 1.12, mid - side * 1.12])

    # RMS normalization + soft transparent analog limiter
    rms = float(np.sqrt(np.mean(data ** 2))) + 1e-8
    gain = min(target_rms / rms, 3.2)
    data = data * gain
    peak = float(np.max(np.abs(data)))
    if peak > 0.92:
        data = np.tanh(data * (0.94 / peak * 1.15)) / np.tanh(1.15) * 0.92

    if loop:
        # Short 22ms cosine edge micro-taper exceeds LAME's MDCT/resampler ringing
        # window so even heavy Taiko downbeats wrap with zero audible click.
        taper = min(int(sr * 0.022), len(data) // 40)
        if taper > 0:
            ramp = 0.5 * (1.0 - np.cos(np.pi * np.arange(taper) / taper))[:, None]
            data[:taper] *= ramp
            data[-taper:] *= ramp[::-1]
    else:
        fade_n = min(len(data) // 6, int(sr * 0.015))
        if fade_n > 0:
            data[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)[:, None]

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = Path(tf.name)
    try:
        clipped = np.clip(data, -0.999, 0.999)
        with wave.open(str(wav_path), "wb") as out:
            out.setnchannels(2)
            out.setsampwidth(2)
            out.setframerate(sr)
            out.writeframes((clipped * 32767).astype("<i2").tobytes())
        mp3_path = ROOT / f"{name}.mp3"
        subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-y",
                "-i",
                str(wav_path),
                "-ar",
                str(MP3_SR),
                "-ac",
                "2",
                "-codec:a",
                "libmp3lame",
                "-b:a",
                bitrate,
                "-joint_stereo",
                "1",
                str(mp3_path),
            ],
            check=True,
        )
        return mp3_path.stat().st_size
    finally:
        wav_path.unlink(missing_ok=True)


def render_seamless_loop(name: str, bpm: float, loop_bars: int, build_pass, bitrate: str = "64k", target_rms: float = 0.145):
    """Render three passes so pass 2 is bracketed by steady-state reverb and the
    pass-3 opening attack, apply high-pass filtering on the continuous render
    before slicing, and verify the decoded MP3 seam jump."""
    loop_beats = loop_bars * 4
    song = MidiSong(bpm)
    build_pass(song, 0)
    build_pass(song, loop_beats)
    build_pass(song, loop_beats * 2)
    with tempfile.TemporaryDirectory() as td:
        mid = Path(td) / f"{name}.mid"
        wav = Path(td) / f"{name}.wav"
        song.write(mid, loop_beats * 3 + 8)
        render_midi(mid, wav)
        audio = load_wav(wav)

    # Filter the continuous 3-pass render BEFORE slicing so filter boundaries never sit on the loop seam.
    audio = highpass_stereo(audio, RENDER_SR)

    loop_samples = round((loop_beats * 60.0 / bpm) * RENDER_SR)
    start = loop_samples
    end = start + loop_samples
    if end + 2048 > len(audio):
        pad = np.zeros((end + 2048 - len(audio), 2))
        audio = np.vstack([audio, pad])
    seg = audio[start:end].copy()
    # Crossfade the opening 25ms with pass 3's matching opening (which carries pass 2's exact tail + downbeat).
    xf = min(1100, loop_samples // 20)
    fade_in = 0.5 * (1.0 - np.cos(np.pi * np.arange(xf) / xf))[:, None]
    fade_out = 1.0 - fade_in
    after_end = audio[end:end + xf]
    seg[:xf] = seg[:xf] * fade_in + after_end * fade_out

    size = master_and_save_mp3(
        name, seg, RENDER_SR, bitrate=bitrate, target_rms=target_rms, loop=True, prefiltered=True
    )
    seam = measure_mp3_seam(ROOT / f"{name}.mp3")
    if seam > 0.01:
        raise RuntimeError(f"{name}.mp3 loop seam jump too large: {seam:.4f}")
    dur = loop_samples / RENDER_SR
    print(f"  {name}.mp3: {dur:.1f}s seamless loop, {size / 1024:.1f} KB (decoded seam jump={seam:.4f})")


# ---------------------------------------------------------------------------
# Five Distinct Original Chinese Xianxia Soundtracks
# ---------------------------------------------------------------------------
def build_camp(song: MidiSong, off: float):
    """云岚听云台 (Cloudwake Sanctuary) — Serene D major pentatonic, 72 BPM, 12 bars (~40s)."""
    if off == 0:
        song.program(0, 77, pan=56, vol=104, reverb=86, chorus=28)   # Shakuhachi (Xiao lead)
        song.program(1, 107, pan=84, vol=94, reverb=78, chorus=20)   # Koto (Guzheng arpeggio)
        song.program(2, 46, pan=40, vol=82, reverb=84, chorus=18)    # Orchestral Harp
        song.program(3, 49, pan=64, vol=68, reverb=95, chorus=35)    # Slow Strings Pad
        song.program(4, 42, pan=50, vol=66, reverb=70, chorus=12)    # Cello bass
        song.program(5, 8, pan=92, vol=64, reverb=92, chorus=32)     # Celesta chimes
        song.program(6, 115, pan=36, vol=42, reverb=65, chorus=0)    # Soft Woodblock

    # D major pentatonic: D4=62, E4=64, F#4=66, A4=69, B4=71, D5=74, E5=76, F#5=78, A5=81
    # 12-bar serene chord progression: D - Bm7 - G - A - D - F#m - G - A - Bm - G - Em7 - A
    chords = [
        (50, [62, 69, 74, 78]), (47, [59, 66, 71, 74]), (43, [55, 62, 67, 71]), (45, [57, 64, 69, 74]),
        (50, [62, 69, 74, 78]), (42, [57, 66, 69, 73]), (43, [55, 62, 66, 71]), (45, [57, 64, 69, 76]),
        (47, [59, 66, 71, 74]), (43, [55, 62, 67, 74]), (40, [52, 59, 64, 71]), (45, [57, 64, 69, 73]),
    ]
    # Lyrical Xiao melody: (bar, beat_in_bar, midi, dur, vel, slide)
    melody = [
        # Phrase A (bars 0-3): Mist rising over mountain terrace
        (0, 0.5, 74, 1.5, 78, -1.0), (0, 2.0, 76, 1.0, 84, 0), (0, 3.0, 78, 1.8, 86, 0.5),
        (1, 1.0, 74, 1.5, 80, 0), (1, 2.5, 71, 1.4, 74, -0.5),
        (2, 0.0, 69, 1.5, 76, -1.0), (2, 1.5, 71, 1.0, 80, 0), (2, 2.5, 74, 1.5, 84, 0),
        (3, 0.0, 76, 2.8, 82, 0.5),
        # Phrase B (bars 4-7): Soaring higher toward cloud peaks
        (4, 0.5, 78, 1.5, 84, -1.0), (4, 2.0, 81, 1.0, 90, 0), (4, 3.0, 78, 1.0, 84, 0),
        (5, 0.0, 76, 1.5, 82, 0), (5, 1.5, 74, 1.0, 78, 0), (5, 2.5, 73, 1.4, 74, 0),
        (6, 0.0, 71, 1.5, 78, -0.5), (6, 1.5, 74, 1.5, 84, 0), (6, 3.0, 76, 1.0, 82, 0),
        (7, 0.0, 74, 2.8, 80, 0),
        # Phrase C (bars 8-11): Reflective return home
        (8, 0.0, 71, 1.5, 78, -1.0), (8, 1.5, 74, 1.0, 82, 0), (8, 2.5, 78, 1.5, 86, 0),
        (9, 0.0, 76, 1.5, 80, 0), (9, 1.5, 74, 1.0, 76, 0), (9, 2.5, 71, 1.5, 74, -0.5),
        (10, 0.0, 69, 1.5, 72, 0), (10, 1.5, 71, 1.0, 76, 0), (10, 2.5, 69, 1.5, 74, 0),
        (11, 0.0, 64, 1.2, 70, 0), (11, 1.2, 69, 2.4, 74, 0.5),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        # Warm strings swell
        song.cc(3, b0, 11, 78)
        song.cc(3, b0 + 2.0, 11, 102)
        song.cc(3, b0 + 3.8, 11, 76)
        for p in notes[:3]:
            song.note(3, p - 12, b0, 4.1, 56)
        # Cello warm root
        song.note(4, bass, b0, 3.8, 64)
        # Guzheng flowing pentatonic figure
        arp = [notes[0], notes[1], notes[2], notes[3], notes[2], notes[1], notes[3], notes[2]]
        for k, p in enumerate(arp):
            vel = 68 if k % 4 == 0 else 54 + (k % 3) * 5
            song.note(1, p, b0 + k * 0.5 + (0.015 if k % 2 else 0), 1.35, vel)
        # Harp gentle chord roll on beat 0 and beat 2
        song.gliss(2, [notes[0] - 12, notes[0], notes[1], notes[2]], b0, 0.22, 62)
        if bar % 2 == 1:
            song.gliss(2, [notes[1], notes[2], notes[3]], b0 + 2.0, 0.18, 52)
        # Guzheng waterfall flourish at end of every 4-bar phrase
        if bar in (3, 7, 11):
            song.gliss(1, [81, 78, 76, 74, 71, 69, 66, 62], b0 + 3.0, 0.85, 68)
            song.note(5, 86 if bar != 7 else 81, b0 + 3.5, 2.0, 58)
        # Delicate meditative woodblock
        if bar % 2 == 0:
            song.note(6, 76, b0 + 2.0, 0.15, 42)
            song.note(6, 72, b0 + 3.5, 0.15, 34)

    for bar, bt, p, dur, vel, slide in melody:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.14)


def build_mountain(song: MidiSong, off: float):
    """青崖山海行 (Mountain & Sky Expedition) — Heroic G major / E minor pentatonic, 92 BPM, 16 bars (~41.7s)."""
    if off == 0:
        song.program(0, 73, pan=58, vol=102, reverb=78, chorus=22)   # Concert Flute (Dizi soaring lead)
        song.program(1, 107, pan=88, vol=96, reverb=72, chorus=16)   # Koto (Guzheng)
        song.program(2, 106, pan=36, vol=82, reverb=62, chorus=10)   # Shamisen (Pipa counter-rhythm)
        song.program(3, 48, pan=64, vol=74, reverb=84, chorus=26)    # String Ensemble 1
        song.program(4, 42, pan=48, vol=78, reverb=62, chorus=10)    # Cello
        song.program(5, 116, pan=64, vol=86, reverb=72, chorus=0)    # Taiko Drum
        song.program(6, 115, pan=80, vol=58, reverb=55, chorus=0)    # Woodblock

    # 16 bars: heroic wuxia/xianxia A-A'-B-C arc in G major / E minor pentatonic (G A B D E)
    chords = [
        (43, [55, 62, 67, 71]), (40, [52, 59, 64, 67]), (48, [60, 64, 67, 71]), (45, [57, 62, 66, 69]),
        (43, [55, 62, 67, 71]), (47, [59, 62, 67, 71]), (45, [57, 64, 67, 72]), (50, [62, 66, 69, 74]),
        (40, [52, 59, 64, 71]), (48, [60, 67, 71, 76]), (50, [62, 69, 74, 78]), (47, [59, 66, 71, 74]),
        (48, [60, 64, 67, 74]), (43, [55, 62, 67, 74]), (45, [57, 64, 69, 74]), (50, [62, 69, 74, 76]),
    ]
    melody = [
        # A section (bars 0-3): Noble opening theme
        (0, 0.0, 74, 1.0, 88, -1.0), (0, 1.0, 76, 0.5, 86, 0), (0, 1.5, 79, 1.5, 92, 0), (0, 3.0, 76, 1.0, 84, 0),
        (1, 0.0, 74, 1.5, 86, 0), (1, 1.5, 71, 1.0, 82, -0.5), (1, 2.5, 69, 1.4, 78, 0),
        (2, 0.0, 67, 1.0, 82, -1.0), (2, 1.0, 69, 0.5, 84, 0), (2, 1.5, 71, 1.0, 86, 0), (2, 2.5, 74, 1.5, 90, 0),
        (3, 0.0, 76, 2.8, 88, 0.5),
        # A' section (bars 4-7): Answering rise
        (4, 0.0, 79, 1.0, 92, -1.0), (4, 1.0, 81, 0.5, 94, 0), (4, 1.5, 83, 1.5, 96, 0), (4, 3.0, 81, 1.0, 88, 0),
        (5, 0.0, 79, 1.5, 90, 0), (5, 1.5, 76, 1.0, 84, 0), (5, 2.5, 74, 1.5, 86, 0),
        (6, 0.0, 76, 1.0, 88, 0), (6, 1.0, 74, 0.5, 84, 0), (6, 1.5, 71, 1.0, 82, 0), (6, 2.5, 74, 1.4, 86, 0),
        (7, 0.0, 74, 2.8, 84, 0),
        # B section (bars 8-11): Sweeping clouds over ridges
        (8, 0.0, 83, 1.5, 94, -1.0), (8, 1.5, 81, 0.5, 88, 0), (8, 2.0, 79, 1.0, 90, 0), (8, 3.0, 76, 1.0, 86, 0),
        (9, 0.0, 79, 1.5, 92, 0), (9, 1.5, 83, 1.0, 96, 0), (9, 2.5, 86, 1.5, 98, 0.5),
        (10, 0.0, 83, 1.0, 92, 0), (10, 1.0, 81, 1.0, 90, 0), (10, 2.0, 79, 1.0, 88, 0), (10, 3.0, 76, 1.0, 84, 0),
        (11, 0.0, 79, 2.5, 88, 0), (11, 3.0, 76, 0.9, 82, 0),
        # C section (bars 12-15): Settling stride back to A
        (12, 0.0, 74, 1.0, 86, 0), (12, 1.0, 76, 1.0, 88, 0), (12, 2.0, 79, 1.5, 92, 0), (12, 3.5, 76, 0.5, 84, 0),
        (13, 0.0, 74, 1.5, 88, 0), (13, 1.5, 71, 1.0, 82, 0), (13, 2.5, 67, 1.5, 80, 0),
        (14, 0.0, 69, 1.0, 82, 0), (14, 1.0, 71, 1.0, 86, 0), (14, 2.0, 74, 1.5, 88, 0), (14, 3.5, 71, 0.5, 80, 0),
        (15, 0.0, 74, 2.6, 86, 0),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        # Lush strings
        for p in notes[:3]:
            song.note(3, p - 12 if bar < 8 else p, b0, 4.05, 58 if bar < 8 else 68)
        # Cello driving half-note root + fifth
        song.note(4, bass, b0, 1.9, 76)
        song.note(4, bass + 7, b0 + 2.0, 1.9, 68)
        # Guzheng flowing 8th-note motif
        pat = [0, 1, 2, 3, 2, 3, 1, 2]
        for k, idx in enumerate(pat):
            song.note(1, notes[idx], b0 + k * 0.5, 1.0, 74 if k in (0, 4) else 58)
        # Pipa crisp syncopated accent
        for bt, idx, vel in [(0.0, 2, 74), (0.75, 1, 60), (1.5, 3, 70), (2.0, 2, 68), (3.0, 3, 72), (3.5, 1, 60)]:
            song.note(2, notes[idx], b0 + bt, 0.45, vel)
        # Taiko & Woodblock mountain march groove
        song.note(5, 43, b0 + 0.0, 0.6, 82 if bar >= 8 else 66)
        song.note(5, 43, b0 + 2.5, 0.5, 62 if bar >= 8 else 48)
        if bar % 2 == 1:
            song.note(5, 48, b0 + 3.5, 0.4, 60)
        for bt, pitch, vel in [(1.0, 76, 56), (2.0, 72, 48), (3.0, 76, 58), (3.5, 79, 44)]:
            song.note(6, pitch, b0 + bt, 0.12, vel)
        if bar in (3, 7, 11, 15):
            song.gliss(1, [notes[0], notes[1], notes[2], notes[3], notes[0] + 12, notes[1] + 12], b0 + 3.2, 0.65, 72)

    for bar, bt, p, dur, vel, slide in melody:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.15)


def build_forest(song: MidiSong, off: float):
    """碧篁幽林 (Misty Bamboo Grove) — Enchanting A minor pentatonic, 82 BPM, 12 bars (~35.1s)."""
    if off == 0:
        song.program(0, 75, pan=54, vol=100, reverb=84, chorus=26)   # Pan Flute (Bamboo Dizi)
        song.program(1, 77, pan=74, vol=88, reverb=88, chorus=24)    # Shakuhachi (Echo duet)
        song.program(2, 46, pan=86, vol=90, reverb=82, chorus=22)    # Orchestral Harp ripples
        song.program(3, 107, pan=36, vol=84, reverb=76, chorus=16)   # Koto accents
        song.program(4, 45, pan=58, vol=80, reverb=66, chorus=10)    # Pizzicato Strings bass
        song.program(5, 11, pan=94, vol=60, reverb=90, chorus=32)    # Vibraphone spirit dew
        song.program(6, 115, pan=28, vol=54, reverb=60, chorus=0)    # Bamboo Woodblock

    # A minor pentatonic: A3=57, C4=60, D4=62, E4=64, G4=67, A4=69, C5=72, D5=74, E5=76, G5=79, A5=81
    chords = [
        (45, [57, 60, 64, 69]), (48, [60, 64, 67, 72]), (50, [62, 64, 69, 74]), (43, [55, 62, 67, 71]),
        (45, [57, 60, 64, 69]), (41, [53, 60, 64, 69]), (43, [55, 62, 67, 74]), (40, [52, 59, 64, 71]),
        (48, [60, 64, 67, 72]), (50, [62, 67, 69, 74]), (45, [57, 64, 69, 72]), (40, [52, 57, 64, 67]),
    ]
    pan_melody = [
        (0, 0.0, 76, 1.0, 82, -1.0), (0, 1.0, 79, 0.5, 86, 0), (0, 1.5, 76, 1.0, 80, 0), (0, 2.5, 74, 1.4, 78, 0),
        (1, 0.0, 72, 1.5, 80, 0), (1, 1.5, 74, 1.0, 84, 0), (1, 2.5, 76, 1.5, 82, 0),
        (2, 0.0, 74, 1.0, 80, 0), (2, 1.0, 72, 1.0, 78, 0), (2, 2.0, 69, 1.8, 76, -0.5),
        (4, 0.0, 81, 1.5, 86, -1.0), (4, 1.5, 79, 0.5, 82, 0), (4, 2.0, 76, 1.0, 84, 0), (4, 3.0, 74, 1.0, 80, 0),
        (5, 0.0, 72, 1.5, 82, 0), (5, 1.5, 69, 1.0, 76, 0), (5, 2.5, 72, 1.5, 80, 0),
        (6, 0.0, 74, 2.0, 84, 0.5), (6, 2.0, 76, 1.8, 82, 0),
        (8, 0.0, 79, 1.0, 86, 0), (8, 1.0, 81, 1.0, 88, 0), (8, 2.0, 79, 1.0, 84, 0), (8, 3.0, 76, 1.0, 80, 0),
        (9, 0.0, 74, 1.5, 82, 0), (9, 1.5, 76, 1.0, 84, 0), (9, 2.5, 72, 1.5, 78, 0),
        (10, 0.0, 69, 2.0, 80, -0.5), (10, 2.0, 72, 1.0, 78, 0), (10, 3.0, 74, 1.0, 80, 0),
    ]
    # Call-and-response Xiao echoes on resting bars (3, 7, 11)
    xiao_echo = [
        (3, 0.5, 67, 1.0, 74, -1.0), (3, 1.5, 69, 1.0, 76, 0), (3, 2.5, 71, 1.4, 72, 0),
        (7, 0.5, 74, 1.0, 76, 0), (7, 1.5, 71, 1.0, 74, -0.5), (7, 2.5, 69, 1.4, 72, 0),
        (11, 0.5, 72, 1.0, 76, 0), (11, 1.5, 69, 1.0, 74, 0), (11, 2.5, 67, 1.4, 70, -0.5),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        # Playful pizzicato bass pattern
        for bt, p, vel in [(0.0, bass, 78), (1.0, bass + 12, 62), (1.5, bass + 7, 68), (2.5, bass + 12, 64), (3.0, bass + 7, 70)]:
            song.note(4, p, b0 + bt, 0.5, vel)
        # Shimmering harp water ripples
        rip = [notes[0], notes[2], notes[1], notes[3], notes[2], notes[3], notes[1], notes[2]]
        for k, p in enumerate(rip):
            song.note(2, p, b0 + k * 0.5, 1.2, 64 if k % 2 == 0 else 52)
        # Koto syncopated bamboo-wind plucks
        song.note(3, notes[3], b0 + 0.5, 1.1, 68)
        song.note(3, notes[2], b0 + 2.0, 1.1, 66)
        song.note(3, notes[1] + 12, b0 + 3.25, 0.9, 60)
        # Spirit-dew vibraphone bell
        if bar % 2 == 0:
            song.note(5, notes[3] + 12, b0 + 1.0, 2.2, 54)
        # Crisp bamboo woodblock
        for bt, p, vel in [(0.5, 79, 46), (1.5, 74, 52), (2.5, 79, 44), (3.5, 72, 56)]:
            song.note(6, p, b0 + bt, 0.1, vel)

    for bar, bt, p, dur, vel, slide in pan_melody:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.12)
    for bar, bt, p, dur, vel, slide in xiao_echo:
        song.expressive_note(1, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.14)


def build_battle(song: MidiSong, off: float):
    """赤砂激战 (Fierce Realm Skirmish) — Driving D minor pentatonic, 118 BPM, 16 bars (~32.5s)."""
    if off == 0:
        song.program(0, 73, pan=56, vol=104, reverb=68, chorus=20)   # Concert Flute (Heroic Dizi)
        song.program(1, 110, pan=74, vol=92, reverb=72, chorus=24)   # Fiddle (Erhu counter-lead)
        song.program(2, 106, pan=88, vol=98, reverb=54, chorus=12)   # Shamisen (Rapid Pipa ostinato)
        song.program(3, 48, pan=64, vol=82, reverb=74, chorus=24)    # String Ensemble 1
        song.program(4, 43, pan=50, vol=88, reverb=52, chorus=8)     # Contrabass / Low Cello
        song.program(5, 116, pan=64, vol=108, reverb=64, chorus=0)   # Taiko War Drum
        song.program(6, 117, pan=40, vol=86, reverb=56, chorus=0)    # Melodic Tom
        song.program(7, 115, pan=92, vol=70, reverb=45, chorus=0)    # Woodblock clack
        song.program(9, 0, pan=64, vol=74, reverb=55, chorus=0)      # GM Percussion (cymbals/shaker)

    # D minor pentatonic (D F G A C): Dm - C - Bb - A - Dm - Gm - Bb - A ...
    chords = [
        (38, [50, 57, 62, 65]), (36, [48, 55, 60, 64]), (34, [46, 53, 58, 62]), (33, [45, 52, 57, 61]),
        (38, [50, 57, 62, 65]), (43, [55, 58, 62, 67]), (34, [46, 53, 58, 65]), (33, [45, 52, 57, 64]),
        (41, [53, 57, 60, 65]), (36, [48, 55, 60, 67]), (38, [50, 57, 62, 69]), (33, [45, 52, 57, 64]),
        (34, [46, 53, 58, 62]), (36, [48, 55, 60, 64]), (38, [50, 57, 62, 65]), (33, [45, 52, 57, 61]),
    ]
    dizi_lead = [
        # Bars 0-3: Fierce martial entrance
        (0, 0.0, 74, 0.75, 96, -1.0), (0, 0.75, 77, 0.75, 94, 0), (0, 1.5, 79, 1.0, 100, 0), (0, 2.5, 81, 1.5, 102, 0.5),
        (1, 0.0, 79, 0.75, 94, 0), (1, 0.75, 77, 0.75, 90, 0), (1, 1.5, 74, 1.0, 92, 0), (1, 2.5, 72, 1.5, 88, 0),
        (2, 0.0, 74, 1.0, 94, 0), (2, 1.0, 72, 0.5, 88, 0), (2, 1.5, 69, 1.0, 90, 0), (2, 2.5, 74, 1.5, 96, 0),
        (3, 0.0, 76, 2.5, 96, 0.5), (3, 3.0, 79, 0.9, 92, 0),
        # Bars 4-7: Relentless charge
        (4, 0.0, 81, 1.0, 100, -0.5), (4, 1.0, 79, 0.5, 94, 0), (4, 1.5, 77, 1.0, 96, 0), (4, 2.5, 74, 1.5, 94, 0),
        (5, 0.0, 79, 1.0, 98, 0), (5, 1.0, 81, 0.5, 96, 0), (5, 1.5, 84, 1.5, 102, 0), (5, 3.0, 81, 1.0, 94, 0),
        (6, 0.0, 79, 1.0, 96, 0), (6, 1.0, 77, 1.0, 92, 0), (6, 2.0, 74, 1.0, 90, 0), (6, 3.0, 72, 1.0, 88, 0),
        (7, 0.0, 74, 2.5, 94, 0), (7, 3.0, 72, 0.9, 86, 0),
        # Bars 8-11: Heroic soaring bridge
        (8, 0.0, 81, 1.5, 100, -1.0), (8, 1.5, 84, 1.0, 104, 0), (8, 2.5, 86, 1.5, 106, 0.5),
        (9, 0.0, 84, 1.0, 98, 0), (9, 1.0, 81, 1.0, 96, 0), (9, 2.0, 79, 2.0, 94, 0),
        (10, 0.0, 81, 0.75, 98, 0), (10, 0.75, 79, 0.75, 94, 0), (10, 1.5, 77, 1.0, 96, 0), (10, 2.5, 74, 1.5, 92, 0),
        (11, 0.0, 76, 3.0, 96, 0.5),
        # Bars 12-15: Final blade clash
        (12, 0.0, 77, 1.0, 96, 0), (12, 1.0, 79, 0.5, 92, 0), (12, 1.5, 81, 1.0, 100, 0), (12, 2.5, 79, 1.5, 96, 0),
        (13, 0.0, 76, 1.0, 94, 0), (13, 1.0, 74, 1.0, 92, 0), (13, 2.0, 72, 1.5, 90, 0),
        (14, 0.0, 74, 1.0, 98, -0.5), (14, 1.0, 77, 1.0, 96, 0), (14, 2.0, 79, 1.0, 98, 0), (14, 3.0, 81, 1.0, 102, 0),
        (15, 0.0, 76, 2.5, 96, 0), (15, 3.0, 73, 0.9, 90, 0),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        # Driving Contrabass 8th/quarter pulse
        for bt, p, vel in [(0.0, bass, 94), (1.0, bass, 82), (1.5, bass + 7, 86), (2.0, bass, 92), (3.0, bass + 5, 84), (3.5, bass + 7, 88)]:
            song.note(4, p, b0 + bt, 0.45, vel)
        # Dramatic String chords
        for p in notes[1:]:
            song.note(3, p, b0, 2.0, 72 if bar < 8 else 82)
            song.note(3, p, b0 + 2.0, 2.0, 68 if bar < 8 else 78)
        # Rapid Pipa / Shamisen martial ostinato
        ost = [0, 2, 3, 2, 1, 2, 3, 2]
        for k, idx in enumerate(ost):
            song.note(2, notes[idx] + 12, b0 + k * 0.5, 0.35, 92 if k % 4 == 0 else 74)
            if k in (1, 5):
                song.note(2, notes[idx] + 12, b0 + k * 0.5 + 0.25, 0.2, 66)
        # Erhu / Fiddle heroic harmony on B/C sections
        if bar >= 8:
            song.expressive_note(1, notes[2] + 12, b0, 2.0, 78, slide=-0.5, vib=0.16)
            song.expressive_note(1, notes[3] + 12, b0 + 2.0, 1.9, 82, slide=0.0, vib=0.16)
        # Taiko + Tom + Woodblock battle percussion
        for bt, p, vel in [(0.0, 40, 104), (1.5, 40, 86), (2.0, 40, 98), (3.0, 45, 90), (3.5, 40, 88)]:
            song.note(5, p, b0 + bt, 0.45, vel)
        for bt, p, vel in [(0.5, 52, 74), (2.5, 55, 78), (3.25, 52, 72), (3.75, 48, 82)]:
            song.note(6, p, b0 + bt, 0.28, vel)
        for bt in (1.0, 2.0, 3.0):
            song.note(7, 79, b0 + bt, 0.1, 66)
        # Chinese cymbal accent at phrase boundaries
        if bar in (0, 8):
            song.note(9, 52, b0, 1.5, 76)
        elif bar in (4, 12):
            song.note(9, 49, b0, 1.2, 68)
        for k in range(8):
            song.note(9, 70, b0 + k * 0.5, 0.1, 46 if k % 2 else 58)

    for bar, bt, p, dur, vel, slide in dizi_lead:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.14)


def build_boss(song: MidiSong, off: float):
    """灵脉决战 (Apex Boss Showdown) — Intense E minor / Phrygian Xianxia boss theme, 128 BPM, 16 bars (~30s)."""
    if off == 0:
        song.program(0, 73, pan=54, vol=106, reverb=72, chorus=22)   # High Concert Flute (Piercing Dizi)
        song.program(1, 110, pan=74, vol=98, reverb=76, chorus=26)   # Fiddle (Dramatic Erhu)
        song.program(2, 106, pan=92, vol=100, reverb=54, chorus=12)  # Shamisen (Furious Pipa)
        song.program(3, 48, pan=64, vol=92, reverb=80, chorus=28)    # Full String Ensemble
        song.program(4, 43, pan=50, vol=94, reverb=56, chorus=8)     # Contrabass
        song.program(5, 116, pan=64, vol=116, reverb=68, chorus=0)   # Thunderous Taiko
        song.program(6, 47, pan=44, vol=96, reverb=74, chorus=0)     # Timpani
        song.program(7, 14, pan=84, vol=82, reverb=92, chorus=20)    # Tubular Bells (Ominous temple strike)
        song.program(9, 0, pan=64, vol=84, reverb=60, chorus=0)      # GM Cymbals & percussion

    # Em - F(Phrygian!) - Em - D - C - B7 - Em - B7 | Am - Em - C - B7 - Em - F - C - B7
    chords = [
        (40, [52, 59, 64, 67]), (41, [53, 57, 60, 64]), (40, [52, 59, 64, 67]), (38, [50, 57, 62, 66]),
        (36, [48, 55, 60, 64]), (35, [47, 54, 59, 63]), (40, [52, 59, 64, 67]), (35, [47, 54, 59, 66]),
        (45, [57, 60, 64, 69]), (40, [52, 59, 64, 67]), (36, [48, 55, 60, 67]), (35, [47, 54, 59, 63]),
        (40, [52, 59, 64, 71]), (41, [53, 57, 60, 69]), (36, [48, 55, 60, 67]), (35, [47, 54, 59, 66]),
    ]
    flute_lead = [
        # Bars 0-3: Ominous urgent boss theme
        (0, 0.0, 76, 1.0, 102, -0.5), (0, 1.0, 79, 0.5, 98, 0), (0, 1.5, 83, 1.0, 106, 0), (0, 2.5, 84, 1.5, 108, 0.5),
        (1, 0.0, 83, 0.75, 100, 0), (1, 0.75, 81, 0.75, 98, 0), (1, 1.5, 79, 1.0, 96, 0), (1, 2.5, 77, 1.5, 100, 0),
        (2, 0.0, 76, 1.0, 100, 0), (2, 1.0, 79, 1.0, 98, 0), (2, 2.0, 83, 2.0, 104, 0),
        (3, 0.0, 81, 1.5, 100, 0), (3, 1.5, 79, 1.0, 96, 0), (3, 2.5, 78, 1.5, 98, 0),
        # Bars 4-7: Escalation
        (4, 0.0, 79, 1.0, 102, 0), (4, 1.0, 83, 1.0, 104, 0), (4, 2.0, 84, 1.0, 106, 0), (4, 3.0, 83, 1.0, 102, 0),
        (5, 0.0, 81, 1.0, 100, 0), (5, 1.0, 79, 1.0, 98, 0), (5, 2.0, 78, 2.0, 102, 0.5),
        (6, 0.0, 76, 1.5, 102, -0.5), (6, 1.5, 79, 1.0, 100, 0), (6, 2.5, 83, 1.5, 106, 0),
        (7, 0.0, 86, 2.5, 108, 0.5), (7, 3.0, 83, 0.9, 98, 0),
        # Bars 8-11: Dramatic climax duet
        (8, 0.0, 88, 1.5, 110, -0.5), (8, 1.5, 86, 0.5, 102, 0), (8, 2.0, 84, 1.0, 104, 0), (8, 3.0, 81, 1.0, 100, 0),
        (9, 0.0, 83, 1.5, 106, 0), (9, 1.5, 79, 1.0, 100, 0), (9, 2.5, 76, 1.5, 98, 0),
        (10, 0.0, 79, 1.0, 102, 0), (10, 1.0, 81, 1.0, 104, 0), (10, 2.0, 83, 1.0, 106, 0), (10, 3.0, 84, 1.0, 108, 0),
        (11, 0.0, 83, 3.0, 106, 0.5),
        # Bars 12-15: Final surge back into loop
        (12, 0.0, 88, 1.0, 110, 0), (12, 1.0, 86, 0.5, 104, 0), (12, 1.5, 83, 1.0, 106, 0), (12, 2.5, 81, 1.5, 102, 0),
        (13, 0.0, 84, 1.0, 108, 0), (13, 1.0, 83, 1.0, 104, 0), (13, 2.0, 81, 1.0, 102, 0), (13, 3.0, 77, 1.0, 100, 0),
        (14, 0.0, 79, 1.5, 104, 0), (14, 1.5, 83, 1.0, 106, 0), (14, 2.5, 79, 1.5, 102, 0),
        (15, 0.0, 78, 2.0, 104, 0), (15, 2.0, 83, 1.8, 108, 0.5),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        # Galloping Contrabass & Timpani
        for k, bt in enumerate([0.0, 0.5, 0.75, 1.0, 1.5, 2.0, 2.5, 2.75, 3.0, 3.5]):
            song.note(4, bass if k % 5 != 3 else bass + 7, b0 + bt, 0.25, 100 if bt in (0.0, 2.0) else 80)
        for bt in (0.0, 1.5, 2.0, 3.0, 3.5):
            song.note(6, bass, b0 + bt, 0.45, 98 if bt in (0.0, 2.0) else 82)
        # Dramatic Strings tremolo/power chords
        for p in notes:
            song.note(3, p, b0, 2.0, 84)
            song.note(3, p, b0 + 2.0, 2.0, 88)
        # Furious Pipa 16th/8th gallop
        for k in range(8):
            p = notes[k % 4] + 12
            song.note(2, p, b0 + k * 0.5, 0.28, 96 if k % 2 == 0 else 78)
            if k in (0, 2, 4, 6):
                song.note(2, notes[(k + 1) % 4] + 12, b0 + k * 0.5 + 0.25, 0.2, 72)
        # Erhu passionate harmony octave below/thirds
        song.expressive_note(1, notes[2] + 12, b0, 1.9, 86, slide=-0.5, vib=0.18)
        song.expressive_note(1, notes[3] + 12, b0 + 2.0, 1.9, 90, slide=0.0, vib=0.18)
        # Thunderous Taiko battery
        for bt, p, vel in [(0.0, 38, 114), (0.75, 43, 88), (1.0, 38, 96), (1.5, 43, 94), (2.0, 38, 112), (2.75, 43, 90), (3.0, 45, 98), (3.5, 38, 102)]:
            song.note(5, p, b0 + bt, 0.4, vel)
        # Tubular Bells on major dramatic turns
        if bar in (0, 4, 8, 12):
            song.note(7, bass + 24, b0, 3.2, 86)
            song.note(9, 52 if bar in (0, 8) else 49, b0, 1.8, 86)
        if bar in (7, 15):
            # Drum fill into next section
            for k in range(4):
                song.note(5, 48 - k * 2, b0 + 3.0 + k * 0.25, 0.22, 92 + k * 6)
                song.note(6, bass + 7, b0 + 3.0 + k * 0.25, 0.22, 86 + k * 5)

    for bar, bt, p, dur, vel, slide in flute_lead:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.16)


def build_frost(song: MidiSong, off: float):
    """霜华废墟 (Frostblossom Ruins) — Crystalline F# minor pentatonic, 78 BPM, 12 bars (~36.9s)."""
    if off == 0:
        song.program(0, 77, pan=54, vol=102, reverb=92, chorus=28)   # Shakuhachi (Lonely winter Xiao)
        song.program(1, 8, pan=84, vol=88, reverb=94, chorus=34)     # Celesta (Falling snow crystals)
        song.program(2, 46, pan=40, vol=86, reverb=88, chorus=22)    # Orchestral Harp (Glacial ripples)
        song.program(3, 49, pan=64, vol=68, reverb=96, chorus=36)    # Slow Strings (Cold mist pad)
        song.program(4, 42, pan=48, vol=72, reverb=74, chorus=12)    # Cello anchor
        song.program(5, 11, pan=94, vol=64, reverb=94, chorus=32)    # Vibraphone frost shimmer
        song.program(6, 14, pan=30, vol=58, reverb=96, chorus=20)    # Distant temple bell

    # F# minor pentatonic: F#4=66, A4=69, B4=71, C#5=73, E5=76, F#5=78, A5=81
    chords = [
        (42, [54, 57, 61, 66]), (45, [57, 61, 64, 69]), (47, [59, 62, 66, 71]), (49, [61, 64, 68, 73]),
        (42, [54, 57, 61, 66]), (38, [50, 57, 62, 66]), (40, [52, 59, 64, 68]), (49, [61, 64, 68, 73]),
        (47, [59, 66, 71, 74]), (45, [57, 64, 69, 73]), (40, [52, 59, 64, 71]), (42, [54, 61, 66, 69]),
    ]
    xiao_lead = [
        (0, 0.5, 73, 1.5, 78, -1.0), (0, 2.0, 76, 1.0, 82, 0), (0, 3.0, 78, 1.8, 84, 0.5),
        (1, 1.0, 76, 1.5, 78, 0), (1, 2.5, 73, 1.4, 74, -0.5),
        (2, 0.0, 71, 1.5, 76, -0.5), (2, 1.5, 73, 1.0, 80, 0), (2, 2.5, 76, 1.5, 82, 0),
        (3, 0.0, 73, 2.8, 76, 0),
        (4, 0.5, 78, 1.5, 84, -1.0), (4, 2.0, 81, 1.0, 88, 0), (4, 3.0, 78, 1.0, 82, 0),
        (5, 0.0, 76, 1.5, 80, 0), (5, 1.5, 73, 1.0, 76, 0), (5, 2.5, 71, 1.5, 74, -0.5),
        (6, 0.0, 73, 2.0, 78, 0), (6, 2.0, 71, 1.8, 74, 0),
        (7, 0.0, 68, 2.5, 72, 0),
        (8, 0.5, 74, 1.5, 82, -0.5), (8, 2.0, 73, 1.0, 78, 0), (8, 3.0, 71, 1.0, 76, 0),
        (9, 0.0, 73, 1.5, 80, 0), (9, 1.5, 76, 1.0, 82, 0), (9, 2.5, 73, 1.4, 76, 0),
        (10, 0.0, 71, 1.5, 74, -0.5), (10, 1.5, 69, 1.0, 72, 0), (10, 2.5, 68, 1.4, 70, 0),
        (11, 0.0, 66, 2.8, 74, 0),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        song.cc(3, b0, 11, 74)
        song.cc(3, b0 + 2.0, 11, 98)
        song.cc(3, b0 + 3.8, 11, 72)
        for p in notes[:3]:
            song.note(3, p, b0, 4.1, 54)
        song.note(4, bass, b0, 3.8, 66)
        # Crystalline snow-drop Celesta pattern
        snow = [notes[3] + 12, notes[2] + 12, notes[1] + 12, notes[3] + 12, notes[2] + 12, notes[0] + 12]
        for k, bt in enumerate([0.0, 0.75, 1.5, 2.0, 2.75, 3.5]):
            song.note(1, snow[k], b0 + bt, 1.1, 66 if k in (0, 3) else 52)
        # Glacial Harp arpeggios
        for k, idx in enumerate([0, 1, 2, 3, 2, 1, 3, 2]):
            song.note(2, notes[idx], b0 + k * 0.5, 1.2, 62 if k % 4 == 0 else 48)
        if bar % 2 == 1:
            song.note(5, notes[3] + 12, b0 + 2.0, 2.4, 56)
        if bar in (0, 4, 8):
            song.note(6, notes[0] + 12, b0, 3.4, 58)
        if bar in (3, 7, 11):
            song.gliss(2, [81, 78, 76, 73, 71, 69, 66], b0 + 3.0, 0.85, 60)

    for bar, bt, p, dur, vel, slide in xiao_lead:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.14)


def build_volcano(song: MidiSong, off: float):
    """赤砂地脉 (Crimson Forge Veins) — Fiery D Phrygian/pentatonic, 112 BPM, 16 bars (~34.3s)."""
    if off == 0:
        song.program(0, 110, pan=58, vol=102, reverb=70, chorus=24)  # Fiddle (Blazing Erhu lead)
        song.program(1, 73, pan=74, vol=92, reverb=72, chorus=20)    # Concert Flute (High fire wind)
        song.program(2, 106, pan=90, vol=98, reverb=54, chorus=12)   # Shamisen (Forge Pipa riffs)
        song.program(3, 48, pan=64, vol=82, reverb=74, chorus=24)    # String Ensemble 1
        song.program(4, 43, pan=48, vol=92, reverb=54, chorus=8)     # Contrabass molten pulse
        song.program(5, 116, pan=64, vol=114, reverb=66, chorus=0)   # Heavy Taiko furnace drum
        song.program(6, 47, pan=40, vol=94, reverb=70, chorus=0)     # Timpani magma rumble
        song.program(7, 14, pan=82, vol=86, reverb=84, chorus=16)    # Anvil Tubular Bell
        song.program(9, 0, pan=64, vol=78, reverb=56, chorus=0)      # Percussion/cymbals

    # D Phrygian / minor: Dm - Eb - Dm - C - Bb - A - Dm - A | Gm - Eb - Dm - C - Bb - Eb - C - A
    chords = [
        (38, [50, 57, 62, 65]), (39, [51, 55, 58, 63]), (38, [50, 57, 62, 65]), (36, [48, 55, 60, 64]),
        (34, [46, 53, 58, 62]), (33, [45, 52, 57, 61]), (38, [50, 57, 62, 65]), (33, [45, 52, 57, 64]),
        (43, [55, 58, 62, 67]), (39, [51, 58, 63, 67]), (38, [50, 57, 62, 65]), (36, [48, 55, 60, 67]),
        (34, [46, 53, 58, 65]), (39, [51, 55, 58, 67]), (36, [48, 55, 60, 64]), (33, [45, 52, 57, 61]),
    ]
    erhu_lead = [
        (0, 0.0, 74, 1.0, 96, -1.0), (0, 1.0, 77, 0.5, 92, 0), (0, 1.5, 74, 1.0, 94, 0), (0, 2.5, 75, 1.5, 98, 0.5),
        (1, 0.0, 74, 1.0, 92, 0), (1, 1.0, 72, 1.0, 90, 0), (1, 2.0, 69, 2.0, 94, -0.5),
        (2, 0.0, 74, 1.0, 96, 0), (2, 1.0, 77, 1.0, 98, 0), (2, 2.0, 79, 2.0, 102, 0.5),
        (3, 0.0, 77, 1.0, 94, 0), (3, 1.0, 76, 1.0, 92, 0), (3, 2.0, 72, 1.8, 90, 0),
        (4, 0.0, 74, 1.5, 96, 0), (4, 1.5, 77, 1.0, 98, 0), (4, 2.5, 81, 1.5, 104, 0.5),
        (5, 0.0, 79, 1.0, 96, 0), (5, 1.0, 77, 1.0, 94, 0), (5, 2.0, 76, 2.0, 96, 0),
        (6, 0.0, 74, 1.5, 98, -0.5), (6, 1.5, 72, 1.0, 92, 0), (6, 2.5, 74, 1.5, 96, 0),
        (7, 0.0, 73, 2.6, 94, 0),
        (8, 0.0, 79, 1.5, 100, -1.0), (8, 1.5, 82, 1.0, 104, 0), (8, 2.5, 81, 1.5, 102, 0),
        (9, 0.0, 79, 1.0, 98, 0), (9, 1.0, 75, 1.0, 96, 0), (9, 2.0, 79, 2.0, 100, 0),
        (10, 0.0, 81, 1.0, 102, 0), (10, 1.0, 79, 1.0, 98, 0), (10, 2.0, 77, 1.0, 96, 0), (10, 3.0, 74, 1.0, 94, 0),
        (11, 0.0, 76, 2.8, 96, 0.5),
        (12, 0.0, 77, 1.5, 98, 0), (12, 1.5, 74, 1.0, 94, 0), (12, 2.5, 75, 1.5, 98, 0),
        (13, 0.0, 79, 1.5, 102, 0), (13, 1.5, 77, 1.0, 98, 0), (13, 2.5, 75, 1.5, 96, 0),
        (14, 0.0, 74, 1.0, 96, 0), (14, 1.0, 72, 1.0, 92, 0), (14, 2.0, 74, 1.8, 96, 0),
        (15, 0.0, 73, 2.8, 94, 0),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        # Heavy forge bass pulse
        for bt, p, vel in [(0.0, bass, 98), (1.0, bass, 86), (1.75, bass + 7, 88), (2.0, bass, 94), (3.0, bass + 7, 86)]:
            song.note(4, p, b0 + bt, 0.5, vel)
        for bt in (0.0, 2.0, 3.5):
            song.note(6, bass, b0 + bt, 0.5, 92 if bt == 0.0 else 80)
        for p in notes[1:]:
            song.note(3, p, b0, 2.0, 74 if bar < 8 else 82)
            song.note(3, p, b0 + 2.0, 2.0, 70 if bar < 8 else 78)
        # Fiery Shamisen syncopated pattern
        for k, bt in enumerate([0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5]):
            song.note(2, notes[k % 4] + 12, b0 + bt, 0.35, 92 if k % 2 == 0 else 76)
        # High Flute fiery accents on bars 8-15
        if bar >= 8 and bar % 2 == 0:
            song.expressive_note(1, notes[3] + 12, b0 + 2.0, 1.8, 86, slide=-0.5, vib=0.14)
        # Heavy forge Taiko rhythm (boom - boom-ba - boom!)
        for bt, p, vel in [(0.0, 38, 112), (1.25, 43, 86), (2.0, 38, 104), (2.75, 43, 84), (3.25, 45, 92)]:
            song.note(5, p, b0 + bt, 0.42, vel)
        # Metallic forge anvil bell strikes
        if bar in (0, 4, 8, 12):
            song.note(7, 69 if bar in (0, 8) else 74, b0, 2.4, 82)
            song.note(9, 52 if bar in (0, 8) else 49, b0, 1.4, 72)

    for bar, bt, p, dur, vel, slide in erhu_lead:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.18)


def build_sky(song: MidiSong, off: float):
    """浮岚天阙 (Celestial Cloud Spire) — Radiant E major pentatonic, 96 BPM, 12 bars (~30.0s)."""
    if off == 0:
        song.program(0, 73, pan=56, vol=104, reverb=86, chorus=26)   # Concert Flute (Soaring sky Dizi)
        song.program(1, 107, pan=86, vol=94, reverb=82, chorus=20)   # Koto (Cloud Guzheng)
        song.program(2, 46, pan=38, vol=92, reverb=88, chorus=22)    # Orchestral Harp waterfalls
        song.program(3, 48, pan=64, vol=78, reverb=90, chorus=28)    # Majestic Strings
        song.program(4, 42, pan=50, vol=74, reverb=68, chorus=12)    # Cello foundation
        song.program(5, 8, pan=94, vol=72, reverb=92, chorus=30)     # Celesta starlight
        song.program(6, 14, pan=34, vol=68, reverb=94, chorus=20)    # Celestial Bell
        song.program(7, 116, pan=64, vol=72, reverb=72, chorus=0)    # Gentle ceremonial Taiko

    # E major pentatonic: E4=64, F#4=66, G#4=68, B4=71, C#5=73, E5=76, F#5=78, G#5=80, B5=83
    chords = [
        (40, [52, 59, 64, 68]), (44, [56, 59, 64, 71]), (45, [57, 61, 64, 68]), (47, [59, 64, 66, 71]),
        (40, [52, 59, 64, 68]), (49, [61, 64, 68, 73]), (45, [57, 64, 68, 73]), (47, [59, 66, 71, 75]),
        (49, [61, 68, 73, 76]), (45, [57, 64, 68, 76]), (42, [54, 61, 66, 71]), (47, [59, 66, 71, 76]),
    ]
    dizi_lead = [
        (0, 0.0, 76, 1.5, 90, -1.0), (0, 1.5, 78, 0.5, 88, 0), (0, 2.0, 80, 2.0, 94, 0.5),
        (1, 0.0, 83, 1.5, 96, 0), (1, 1.5, 80, 1.0, 90, 0), (1, 2.5, 78, 1.5, 88, 0),
        (2, 0.0, 76, 1.5, 90, -0.5), (2, 1.5, 73, 1.0, 86, 0), (2, 2.5, 76, 1.5, 90, 0),
        (3, 0.0, 78, 2.8, 90, 0.5),
        (4, 0.0, 80, 1.5, 94, -1.0), (4, 1.5, 83, 1.0, 98, 0), (4, 2.5, 85, 1.5, 100, 0.5),
        (5, 0.0, 83, 1.5, 96, 0), (5, 1.5, 80, 1.0, 92, 0), (5, 2.5, 76, 1.5, 88, 0),
        (6, 0.0, 78, 1.0, 90, 0), (6, 1.0, 80, 1.0, 92, 0), (6, 2.0, 83, 2.0, 96, 0),
        (7, 0.0, 80, 2.8, 92, 0),
        (8, 0.0, 85, 1.5, 98, -0.5), (8, 1.5, 83, 1.0, 94, 0), (8, 2.5, 80, 1.5, 92, 0),
        (9, 0.0, 76, 1.5, 90, 0), (9, 1.5, 78, 1.0, 92, 0), (9, 2.5, 80, 1.5, 94, 0),
        (10, 0.0, 78, 1.5, 88, 0), (10, 1.5, 76, 1.0, 86, 0), (10, 2.5, 73, 1.5, 84, 0),
        (11, 0.0, 76, 2.6, 90, 0.5),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        for p in notes[:3]:
            song.note(3, p, b0, 4.1, 62 if bar < 4 else 72)
        song.note(4, bass, b0, 1.9, 74)
        song.note(4, bass + 7, b0 + 2.0, 1.9, 68)
        # Radiant rising Harp waterfalls
        song.gliss(2, [notes[0], notes[1], notes[2], notes[3], notes[0] + 12, notes[1] + 12], b0, 0.42, 74)
        song.gliss(2, [notes[1], notes[2], notes[3], notes[1] + 12], b0 + 2.0, 0.34, 64)
        # Koto shimmering upper rhythm
        for k, idx in enumerate([2, 3, 1, 2, 3, 2, 1, 3]):
            song.note(1, notes[idx] + 12, b0 + k * 0.5, 0.9, 68 if k % 4 == 0 else 56)
        if bar % 2 == 0:
            song.note(5, notes[3] + 12, b0 + 1.0, 1.8, 62)
        if bar in (0, 4, 8):
            song.note(6, notes[0] + 24, b0, 3.0, 68)
        song.note(7, 45, b0, 0.55, 68)
        song.note(7, 45, b0 + 2.5, 0.45, 52)

    for bar, bt, p, dur, vel, slide in dizi_lead:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.16)


def build_abyss(song: MidiSong, off: float):
    """玄潮归墟 (Abyssal Tide Sanctum) — Deep G minor/Dorian pentatonic, 84 BPM, 12 bars (~34.3s)."""
    if off == 0:
        song.program(0, 77, pan=54, vol=104, reverb=90, chorus=28)   # Shakuhachi (Haunting ocean Xiao)
        song.program(1, 46, pan=84, vol=92, reverb=88, chorus=26)    # Orchestral Harp (Rolling currents)
        song.program(2, 107, pan=36, vol=84, reverb=82, chorus=20)   # Koto (Deep tide plucks)
        song.program(3, 49, pan=64, vol=76, reverb=94, chorus=34)    # Slow Strings (Abyssal depth)
        song.program(4, 43, pan=48, vol=88, reverb=70, chorus=14)    # Contrabass tidal swell
        song.program(5, 11, pan=92, vol=68, reverb=92, chorus=34)    # Vibraphone bioluminescence
        song.program(6, 116, pan=64, vol=84, reverb=78, chorus=0)    # Rolling tide Taiko
        song.program(7, 47, pan=40, vol=82, reverb=78, chorus=0)     # Deep Timpani surge

    # G minor / Dorian: Gm - F - Eb - D - Gm - Cm - F - D - Eb - F - Cm - D
    chords = [
        (43, [55, 58, 62, 67]), (41, [53, 57, 60, 65]), (39, [51, 55, 58, 62]), (38, [50, 57, 62, 65]),
        (43, [55, 58, 62, 67]), (36, [48, 55, 60, 63]), (41, [53, 60, 65, 69]), (38, [50, 57, 62, 66]),
        (39, [51, 58, 62, 67]), (41, [53, 60, 65, 69]), (36, [48, 55, 60, 67]), (38, [50, 57, 62, 65]),
    ]
    xiao_lead = [
        (0, 0.5, 74, 1.5, 84, -1.0), (0, 2.0, 77, 1.0, 88, 0), (0, 3.0, 79, 1.8, 92, 0.5),
        (1, 1.0, 77, 1.5, 84, 0), (1, 2.5, 74, 1.4, 80, -0.5),
        (2, 0.0, 70, 1.5, 82, -1.0), (2, 1.5, 74, 1.0, 86, 0), (2, 2.5, 77, 1.5, 88, 0),
        (3, 0.0, 74, 2.8, 84, 0),
        (4, 0.5, 79, 1.5, 90, -1.0), (4, 2.0, 82, 1.0, 94, 0), (4, 3.0, 79, 1.0, 88, 0),
        (5, 0.0, 75, 1.5, 86, 0), (5, 1.5, 74, 1.0, 82, 0), (5, 2.5, 72, 1.5, 80, -0.5),
        (6, 0.0, 74, 1.5, 84, 0), (6, 1.5, 77, 1.0, 88, 0), (6, 2.5, 79, 1.5, 90, 0),
        (7, 0.0, 78, 2.6, 86, 0.5),
        (8, 0.0, 79, 1.5, 90, 0), (8, 1.5, 77, 1.0, 86, 0), (8, 2.5, 74, 1.5, 84, 0),
        (9, 0.0, 72, 1.5, 82, -0.5), (9, 1.5, 74, 1.0, 84, 0), (9, 2.5, 77, 1.5, 88, 0),
        (10, 0.0, 75, 1.5, 84, 0), (10, 1.5, 74, 1.0, 80, 0), (10, 2.5, 70, 1.5, 78, -0.5),
        (11, 0.0, 74, 2.8, 84, 0),
    ]
    for bar, (bass, notes) in enumerate(chords):
        b0 = off + bar * 4
        # Ocean swell strings CC11 wave
        song.cc(3, b0, 11, 70)
        song.cc(3, b0 + 2.0, 11, 108)
        song.cc(3, b0 + 3.8, 11, 68)
        for p in notes[:3]:
            song.note(3, p, b0, 4.1, 62)
        song.note(4, bass, b0, 2.4, 84)
        song.note(4, bass + 7, b0 + 2.5, 1.4, 74)
        # Rolling Harp wave up-and-down
        wave_pat = [0, 1, 2, 3, 2, 3, 2, 1]
        for k, idx in enumerate(wave_pat):
            song.note(1, notes[idx], b0 + k * 0.5, 1.3, 68 if k in (0, 3) else 54)
        # Deep Koto counterpoint
        song.note(2, notes[2], b0 + 1.0, 1.2, 70)
        song.note(2, notes[3], b0 + 2.5, 1.2, 68)
        # Bioluminescent Vibraphone
        if bar % 2 == 0:
            song.note(5, notes[3] + 12, b0 + 1.5, 2.4, 60)
        # Tidal Taiko & Timpani pulse
        song.note(6, 38, b0, 0.65, 84)
        song.note(7, bass, b0 + 2.0, 0.8, 76)
        song.note(6, 43, b0 + 3.25, 0.45, 68)
        if bar in (3, 7, 11):
            song.gliss(1, [notes[0], notes[1], notes[2], notes[3], notes[0] + 12, notes[2] + 12], b0 + 3.1, 0.75, 68)

    for bar, bt, p, dur, vel, slide in xiao_lead:
        song.expressive_note(0, p, off + bar * 4 + bt, dur, vel, slide=slide, vib=0.16)


# ---------------------------------------------------------------------------
# Organic, Non-8bit Sound Effects (FluidSynth acoustic + filtered physical DSP)
# ---------------------------------------------------------------------------
def synth_midi_sfx(name: str, duration: float, setup_fn, extra_dsp=None):
    song = MidiSong(120)
    setup_fn(song)
    with tempfile.TemporaryDirectory() as td:
        mid = Path(td) / f"{name}.mid"
        wav = Path(td) / f"{name}.wav"
        song.write(mid, duration * 2.0 + 1.0)
        render_midi(mid, wav, gain=0.95)
        audio = load_wav(wav)
    n = round(duration * RENDER_SR)
    if len(audio) < n:
        audio = np.vstack([audio, np.zeros((n - len(audio), 2))])
    seg = audio[:n].copy()
    if extra_dsp is not None:
        seg += extra_dsp(n)
    sz = master_and_save_mp3(f"sfx-{name}", seg, RENDER_SR, bitrate="64k", target_rms=0.19, loop=False)
    print(f"  sfx-{name}.mp3: {duration:.2f}s, {sz / 1024:.1f} KB")


def synth_dsp_sfx(name: str, duration: float, fn):
    n = round(duration * RENDER_SR)
    seg = fn(n)
    if seg.ndim == 1:
        seg = np.column_stack([seg, seg])
    sz = master_and_save_mp3(f"sfx-{name}", seg, RENDER_SR, bitrate="64k", target_rms=0.18, loop=False)
    print(f"  sfx-{name}.mp3: {duration:.2f}s, {sz / 1024:.1f} KB")


def bandpass(x, lo, hi, sr=RENDER_SR):
    b, a = butter(2, [lo / (sr / 2), min(hi / (sr / 2), 0.96)], btype="bandpass")
    return filtfilt(b, a, x)


def generate_all_sfx():
    rng = np.random.default_rng(20261129)

    # 1. swing — crisp bamboo/steel blade air cut with subtle metallic shimmer
    def fx_swing(n):
        t = np.arange(n) / RENDER_SR
        env = np.sin(np.pi * np.clip(t / (n / RENDER_SR), 0, 1)) ** 1.6 * np.exp(-t * 9.5)
        whoosh_l = bandpass(rng.normal(size=n), 650, 3400) * env * 0.65
        whoosh_r = bandpass(rng.normal(size=n), 750, 3800) * env * 0.65
        ring = (np.sin(2 * np.pi * (1480 - 420 * t) * t) * 0.08 + np.sin(2 * np.pi * 2320 * t) * 0.04) * np.exp(-t * 24)
        return np.column_stack([whoosh_l + ring, whoosh_r + ring])
    synth_dsp_sfx("swing", 0.24, fx_swing)

    # 2. dodge — silky wind-step dash
    def fx_dodge(n):
        t = np.arange(n) / RENDER_SR
        env = (t / 0.035).clip(0, 1) * np.exp(-t * 11)
        air_l = bandpass(rng.normal(size=n), 900, 4800) * env * 0.55
        air_r = bandpass(rng.normal(size=n), 1100, 5200) * env * 0.55
        chime = np.sin(2 * np.pi * (880 + 520 * t) * t) * np.exp(-t * 18) * 0.09
        return np.column_stack([air_l + chime, air_r + chime])
    synth_dsp_sfx("dodge", 0.26, fx_dodge)

    # 3. impact — punchy organic weapon hit (taiko thump + crisp steel transient)
    def sfx_impact(song):
        song.program(0, 116, vol=120, reverb=32)  # Taiko body
        song.program(1, 115, vol=105, reverb=24)  # Wood crack
        song.note(0, 42, 0.0, 0.3, 115)
        song.note(1, 68, 0.0, 0.12, 96)
    def impact_edge(n):
        t = np.arange(n) / RENDER_SR
        crack = bandpass(rng.normal(size=n), 1200, 5600) * np.exp(-t * 48) * 0.45
        return np.column_stack([crack, crack])
    synth_midi_sfx("impact", 0.22, sfx_impact, impact_edge)

    # 4. hurt — dull low resonance + subtle cloth thud
    def sfx_hurt(song):
        song.program(0, 116, vol=120, reverb=42)
        song.program(1, 47, vol=100, reverb=40)
        song.note(0, 34, 0.0, 0.35, 118)
        song.note(1, 36, 0.0, 0.3, 98)
    synth_midi_sfx("hurt", 0.26, sfx_hurt)

    # 5. skill — mystic jade sword-chi cast (guzheng chord + airy sweep)
    def sfx_skill(song):
        song.program(0, 107, pan=54, vol=110, reverb=78)
        song.program(1, 8, pan=74, vol=92, reverb=84)
        song.gliss(0, [62, 69, 74, 78, 81], 0.0, 0.14, 104)
        song.note(1, 86, 0.08, 0.65, 90)
    def skill_wind(n):
        t = np.arange(n) / RENDER_SR
        w = bandpass(rng.normal(size=n), 700, 4200) * np.sin(np.pi * np.clip(t / 0.35, 0, 1)) ** 2 * np.exp(-t * 6) * 0.25
        return np.column_stack([w, np.roll(w, 90)])
    synth_midi_sfx("skill", 0.62, sfx_skill, skill_wind)

    # 6. loot — bright crystalline jade chime (Celesta + Harp)
    def sfx_loot(song):
        song.program(0, 8, pan=56, vol=112, reverb=82)
        song.program(1, 46, pan=72, vol=102, reverb=78)
        for i, p in enumerate([74, 81, 86]):
            song.note(0, p, i * 0.11, 0.45, 96 + i * 6)
            song.note(1, p - 12, i * 0.11, 0.45, 82)
    synth_midi_sfx("loot", 0.52, sfx_loot)

    # 7. craft — warm anvil chime + jade resonance (Tubular bell + Koto)
    def sfx_craft(song):
        song.program(0, 14, pan=58, vol=104, reverb=76)
        song.program(1, 107, pan=72, vol=106, reverb=74)
        song.note(0, 74, 0.0, 0.7, 92)
        song.gliss(1, [69, 74, 78, 81], 0.06, 0.22, 98)
    synth_midi_sfx("craft", 0.78, sfx_craft)

    # 8. heal — soft watery harp + breathy flute harmonic
    def sfx_heal(song):
        song.program(0, 46, pan=52, vol=108, reverb=86)
        song.program(1, 75, pan=74, vol=86, reverb=86)
        song.gliss(0, [64, 69, 71, 76, 81], 0.0, 0.26, 94)
        song.note(1, 76, 0.08, 0.5, 80)
    synth_midi_sfx("heal", 0.56, sfx_heal)

    # 9. victory — triumphant Xianxia fanfare (Guzheng cascade + Dizi + Strings + Taiko)
    def sfx_victory(song):
        song.program(0, 107, pan=48, vol=110, reverb=82)
        song.program(1, 73, pan=68, vol=104, reverb=84)
        song.program(2, 48, pan=64, vol=88, reverb=88)
        song.program(3, 116, pan=64, vol=100, reverb=72)
        song.program(4, 14, pan=80, vol=88, reverb=90)
        song.note(3, 45, 0.0, 0.5, 96)
        song.note(3, 50, 0.55, 0.8, 108)
        song.gliss(0, [62, 66, 69, 74, 78, 81, 86], 0.04, 0.52, 104)
        song.expressive_note(1, 74, 0.0, 0.35, 92)
        song.expressive_note(1, 78, 0.35, 0.3, 96)
        song.expressive_note(1, 86, 0.65, 1.4, 108, slide=-0.5, vib=0.14)
        for p in [62, 69, 74, 78]:
            song.note(2, p, 0.55, 1.6, 86)
        song.note(4, 74, 0.65, 1.5, 84)
    synth_midi_sfx("victory", 1.55, sfx_victory)


MUSIC_TRACKS = {
    "camp": (72, 12, build_camp, 0.135),
    "mountain": (92, 16, build_mountain, 0.145),
    "forest": (82, 12, build_forest, 0.135),
    "frost": (78, 12, build_frost, 0.135),
    "volcano": (112, 16, build_volcano, 0.155),
    "sky": (96, 12, build_sky, 0.145),
    "abyss": (84, 12, build_abyss, 0.145),
    "battle": (118, 16, build_battle, 0.155),
    "boss": (128, 16, build_boss, 0.160),
}


if __name__ == "__main__":
    import sys

    selected = sys.argv[1:] or [*MUSIC_TRACKS.keys(), "sfx"]
    print(f"Using SoundFont: {SF2}")
    for key in selected:
        if key == "sfx":
            print("Composing nine acoustic sound effects...")
            generate_all_sfx()
        elif key in MUSIC_TRACKS:
            bpm, bars, fn, rms = MUSIC_TRACKS[key]
            render_seamless_loop(f"music-{key}", bpm, bars, fn, bitrate="64k", target_rms=rms)
        else:
            raise SystemExit(f"Unknown track: {key}")
    print("Done!")
