"""Generate two short original combat cues without external samples."""
import math
from pathlib import Path
import random
import struct
import subprocess

assets = Path(__file__).resolve().parents[1] / "assets"
rate = 22050
rng = random.Random(93823)


def crunch(t):
    thud = math.sin(math.tau * (178 * t - 305 * t * t)) * math.exp(-52 * t)
    grit = rng.uniform(-1, 1) * math.exp(-75 * t)
    return (0.46 * thud + 0.36 * grit) * min(1, t * 1800)


def pack_clear(t):
    sweep = math.sin(math.tau * (110 * t - 155 * t * t)) * math.exp(-19 * t)
    ring = sum(
        math.sin(math.tau * f * (t - at)) * math.exp(-22 * (t - at))
        * min(1, (t - at) * 300)
        for f, at in [(440, 0.025), (659, 0.052), (880, 0.081)] if t > at
    )
    return 0.45 * sweep + 0.18 * ring


for name, cue, duration in [("crunch", crunch, 0.115), ("pack-clear", pack_clear, 0.29)]:
    pcm = b"".join(struct.pack("<h", int(30000 * cue(i / rate))) for i in range(int(rate * duration)))
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1",
         "-i", "pipe:0", "-codec:a", "libmp3lame", "-q:a", "5", str(assets / f"sfx-{name}.mp3")],
        input=pcm, check=True,
    )
