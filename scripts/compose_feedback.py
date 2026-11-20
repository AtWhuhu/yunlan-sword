"""Original short upgrade flourishes and a three-sweep combat cue; no samples."""
from pathlib import Path
import subprocess
import wave
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "assets"
SR = 22050
rng = np.random.default_rng(81127)

for name, duration in [("upgrade", 1.55), ("evolve", 2.05), ("combo", 1.12)]:
    track = np.zeros(int(SR * duration))
    def add(signal, at, gain=1):
        start = int(SR * at)
        n = min(len(signal), len(track) - start)
        if n > 0:
            track[start:start+n] += signal[:n] * gain
    if name == "combo":
        for i, at in enumerate([0, .24, .48]):
            t = np.arange(int(SR * .22)) / SR
            wind = rng.normal(size=len(t))
            wind = np.convolve(wind, np.ones(5) / 5, "same")
            add(wind * np.sin(np.pi * t / .22) ** 2, at, .26)
            add(np.sin(2*np.pi*(530+190*i)*t) * np.exp(-t*35), at+.035, .11)
        t = np.arange(int(SR * .4)) / SR
        add(np.sin(2*np.pi*(82*t-30*t*t)) * np.exp(-t*15), .66, .33)
    else:
        pitches = [67, 74, 79, 86] if name == "upgrade" else [62, 69, 74, 81, 86]
        for i, midi in enumerate(pitches):
            t = np.arange(int(SR * .8)) / SR
            hz = 440 * 2 ** ((midi - 69) / 12)
            bell = (np.sin(2*np.pi*hz*t) + .2*np.sin(2*np.pi*hz*2*t))
            bell *= np.minimum(1,t/.008)*np.exp(-t*5.5)
            add(bell, .07+i*.13, .17)
            add(bell, .28+i*.13, .035)
        t = np.arange(int(SR*.85)) / SR
        for midi in [55, 62, 71]:
            hz = 440 * 2 ** ((midi-69)/12)
            add(np.sin(2*np.pi*hz*t)*np.sin(np.pi*t/.85)**2, .5, .055)
    track *= np.minimum(1,np.arange(len(track))[::-1]/500)
    data = np.tanh(track) * .83
    wav = ROOT / f"sfx-{name}.wav"
    with wave.open(str(wav), "wb") as out:
        out.setnchannels(1);out.setsampwidth(2);out.setframerate(SR)
        out.writeframes((data*32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg","-v","error","-y","-i",str(wav),"-codec:a","libmp3lame","-q:a","5",str(ROOT/f"sfx-{name}.mp3")], check=True)
    wav.unlink()
print("Composed upgrade/evolve musical flourishes and original three-sweep cue")
