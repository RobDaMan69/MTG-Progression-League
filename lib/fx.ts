// Little effects shared by the craft and new-round shows. Browser only.

/** Short sounds made on the fly (no audio files): an anvil clang and fanfares. */
export function sounds() {
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioContext();
  } catch {
    return { clang() {}, fanfare() {}, resume() {}, herald() {} };
  }
  const tone = (freq: number, at: number, len: number, type: OscillatorType, vol: number) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx!.currentTime + at);
    g.gain.linearRampToValueAtTime(vol, ctx!.currentTime + at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx!.currentTime + at + len);
    o.connect(g).connect(ctx!.destination);
    o.start(ctx!.currentTime + at);
    o.stop(ctx!.currentTime + at + len + 0.05);
  };
  return {
    clang() {
      tone(1250, 0, 0.35, 'triangle', 0.25);
      tone(1870, 0, 0.25, 'sine', 0.12);
      tone(160, 0, 0.12, 'square', 0.15);
    },
    resume() {
      ctx?.resume().catch(() => {});
    },
    fanfare() {
      // C E G, then a held C major chord.
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.13, 0.2, 'sawtooth', 0.12));
      [523, 659, 784, 1047].forEach((f) => tone(f, 0.42, 1.1, 'sawtooth', 0.08));
    },
    /** A longer brass call for a new round: G G G C, then a held chord. */
    herald() {
      [392, 392, 392].forEach((f, i) => tone(f, i * 0.16, 0.13, 'sawtooth', 0.11));
      tone(523, 0.5, 0.35, 'sawtooth', 0.12);
      tone(659, 0.85, 0.2, 'sawtooth', 0.11);
      [523, 659, 784, 1047].forEach((f) => tone(f, 1.05, 1.6, 'sawtooth', 0.07));
      tone(131, 1.05, 1.6, 'triangle', 0.15);
    },
  };
}


export function confetti() {
  const colors = ['#ffd36b', '#ff8f52', '#7fd1a8', '#8ab4ff', '#f27ac0', '#fff'];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement('div');
    c.className = 'confetti';
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    document.body.appendChild(c);
    c.animate(
      {
        transform: [
          `translateY(0) rotate(0deg)`,
          `translate(${(Math.random() - 0.5) * 200}px, ${innerHeight + 40}px) rotate(${Math.random() * 900}deg)`,
        ],
      },
      { duration: 1800 + Math.random() * 1600, delay: Math.random() * 400, easing: 'cubic-bezier(.25,.6,.45,1)' },
    ).finished.then(() => c.remove(), () => c.remove());
  }
}
