// Effects shared by the craft and new-round shows. Browser only.

/**
 * Short synth sounds made on the fly (no audio files): soft, airy and a bit
 * sci-fi, to match the game-menu look.
 */
export function sounds() {
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioContext();
  } catch {
    return { resume() {}, scan() {}, chime() {}, sweep() {}, arrive() {}, charge() {}, slash() {}, shimmer() {}, fanfare() {} };
  }
  const c = ctx;
  const out = c.createDynamicsCompressor();
  out.connect(c.destination);

  /** One voice: oscillator → lowpass → envelope, with an optional pitch glide. */
  const tone = (freq: number, at: number, len: number, type: OscillatorType, vol: number, glideTo?: number, attack = 0.01) => {
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    const t = c.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + len);
    f.type = 'lowpass';
    f.frequency.value = 2600;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.05);
  };

  /** Filtered noise that sweeps up then down: a whoosh. */
  const whoosh = (at: number, len: number, vol: number) => {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    const t = c.currentTime + at;
    src.buffer = buf;
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + len * 0.6);
    f.frequency.exponentialRampToValueAtTime(800, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + len * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(out);
    src.start(t);
  };

  return {
    resume() {
      c.resume().catch(() => {});
    },
    /** A rising hum while the card is being scanned in. */
    scan(len = 2.2) {
      tone(180, 0, len, 'sawtooth', 0.04, 720, 0.3);
      tone(360, 0, len, 'sine', 0.05, 1440, 0.3);
    },
    /** A bright, glassy chord: the card is done. */
    chime() {
      whoosh(0, 0.5, 0.12);
      [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.04 + i * 0.05, 1.6, 'sine', 0.09));
      tone(262, 0.04, 1.4, 'triangle', 0.12);
    },
    /** The light line slicing across the screen. */
    sweep() {
      whoosh(0, 0.7, 0.16);
      tone(220, 0, 0.6, 'sine', 0.06, 880);
    },
    /** A soft rising hum while the pack powers up. */
    charge(len = 0.6) {
      tone(110, 0, len, 'sine', 0.05, 220, 0.2);
      tone(330, 0, len, 'triangle', 0.025, 660, 0.25);
    },
    /** The slash: a sharp airy swish, a bright ring and a soft low thump as the pack splits. */
    slash() {
      whoosh(0, 0.22, 0.2);
      tone(2400, 0.02, 0.5, 'sine', 0.06, 1700);
      tone(3600, 0.02, 0.25, 'sine', 0.025, 2600);
      tone(95, 0.1, 0.4, 'sine', 0.22, 42, 0.005);
      whoosh(0.12, 0.55, 0.08);
    },
    /** A light sparkle when a rare or mythic turns face up. */
    shimmer(mythic = false) {
      const base = mythic ? [1319, 1760, 2349] : [1175, 1568];
      base.forEach((f, i) => tone(f, i * 0.06, 0.9, 'sine', 0.05));
    },
    /** The league's end: a rising brassy arpeggio that lands on a wide major chord, with sparkle on top. */
    fanfare() {
      [262, 330, 392].forEach((f, i) => {
        tone(f, i * 0.14, 0.32, 'sawtooth', 0.05, undefined, 0.02);
        tone(f * 2, i * 0.14, 0.32, 'square', 0.012, undefined, 0.02);
      });
      tone(65, 0.42, 3.2, 'sine', 0.24, undefined, 0.05);
      [262, 392, 523, 659, 784, 1047].forEach((f, i) => {
        tone(f, 0.42 + i * 0.03, 3.2, 'sawtooth', 0.028, undefined, 0.12);
        tone(f * 1.006, 0.42 + i * 0.03, 3.2, 'sawtooth', 0.022, undefined, 0.12);
      });
      whoosh(0.4, 0.8, 0.1);
      [2093, 2637, 3136, 4186].forEach((f, i) => tone(f, 0.9 + i * 0.1, 1.2, 'sine', 0.035));
    },
    /** A wide synth chord swelling in under the new round's title. */
    arrive() {
      tone(65, 0.05, 2.4, 'sine', 0.22, undefined, 0.05);
      [262, 392, 523, 659, 784].forEach((f, i) => {
        tone(f, 0.05 + i * 0.07, 2.6, 'sawtooth', 0.03, undefined, 0.35);
        tone(f * 1.005, 0.05 + i * 0.07, 2.6, 'sawtooth', 0.025, undefined, 0.35);
      });
      [1568, 2093].forEach((f, i) => tone(f, 0.4 + i * 0.12, 1.4, 'sine', 0.05));
    },
  };
}

/**
 * Thin streaks of light flying out from a point (in the page's highlight
 * colour), with a few glowing motes.
 */
export function burst(x: number, y: number, count = 28) {
  for (let i = 0; i < count; i++) {
    const s = document.createElement('div');
    const mote = i % 4 === 0;
    s.className = mote ? 'fxmote' : 'fxstreak';
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    document.body.appendChild(s);
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const d = 140 + Math.random() * 260;
    const deg = (a * 180) / Math.PI;
    s.animate(
      mote
        ? { transform: ['translate(-50%,-50%) scale(1)', `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(0)`], opacity: [1, 0] }
        : {
            transform: [`rotate(${deg}deg) translateX(20px) scaleX(.2)`, `rotate(${deg}deg) translateX(${d}px) scaleX(1)`, `rotate(${deg}deg) translateX(${d + 60}px) scaleX(.1)`],
            opacity: [0, 1, 0],
          },
      { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.3,1)' },
    ).finished.then(() => s.remove(), () => s.remove());
  }
}
