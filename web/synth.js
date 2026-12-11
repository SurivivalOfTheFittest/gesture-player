function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

export function createSynth(audio) {
  const master = audio.createGain();
  master.gain.value = 0;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  filter.Q.value = 0.5;
  const voices = [];
  for (let i = 0; i < 4; i += 1) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.value = 220;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(filter);
    osc.start();
    voices.push({ osc, gain });
  }
  filter.connect(master);
  master.connect(audio.destination);

  return {
    output: master,
    setChord(freqs, volume, cutoff) {
      const now = audio.currentTime;
      const active = (freqs || []).filter((freq) => freq >= 20);
      const level = active.length ? 1 / active.length : 0;
      voices.forEach((voice, i) => {
        const freq = freqs[i] || 0;
        if (freq >= 20) {
          voice.osc.frequency.setTargetAtTime(freq, now, 0.02);
          voice.gain.gain.setTargetAtTime(level, now, 0.03);
        } else {
          voice.gain.gain.setTargetAtTime(0, now, 0.02);
        }
      });
      master.gain.setTargetAtTime(clamp(volume, 0, 1) * 0.22, now, 0.04);
      const tilt = (clamp(cutoff, 0.12, 0.85) - 0.12) / 0.73;
      filter.frequency.setTargetAtTime(450 * (8000 / 450) ** tilt, now, 0.05);
    },
    silence() {
      this.setChord([], 0, 0.4);
    },
  };
}
