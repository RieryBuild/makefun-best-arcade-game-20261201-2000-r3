// Synthesized sounds (WebAudio, no audio files): the forge is all in code.
// Audio starts on the first user gesture, as browsers require. Every sound
// is a short oscillator/noise burst; nothing is loaded over the network.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let fireNode = null;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 1800;
    filter.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(gain || 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t);
  }

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    /** A hammer strike: a bright metallic clang. */
    clang(perfect) {
      tone(perfect ? 1180 : 880, 0.16, 'triangle', 0.16, perfect ? 700 : 520);
      tone(perfect ? 1760 : 1320, 0.1, 'sine', 0.08, perfect ? 1100 : 900);
      noise(0.05, 0.06, 3200);
    },
    /** The perfect-timing ping: a clear chime at the ring's peak. */
    ping() {
      tone(1568, 0.22, 'sine', 0.1);
      tone(2093, 0.3, 'sine', 0.06);
    },
    /** A piece cracking: a dull snap. */
    crack() {
      noise(0.12, 0.14, 900);
      tone(220, 0.14, 'square', 0.06, 110);
    },
    /** A quench hiss: steam. */
    hiss() {
      noise(0.5, 0.16, 5200);
      tone(320, 0.4, 'sine', 0.03, 140);
    },
    /** A drop caught on the anvil: a soft metallic tick. */
    tick() {
      tone(660, 0.07, 'triangle', 0.09, 520);
    },
    /** A cinder caught and quenched fast: a sizzle + a bright tick. */
    sizzle() {
      noise(0.25, 0.12, 4200);
      tone(990, 0.1, 'triangle', 0.1, 760);
    },
    /** A burn: a low thud. */
    thud() {
      tone(140, 0.25, 'sine', 0.18, 60);
      noise(0.15, 0.1, 500);
    },
    /** The cat bats a piece off: a meow (two sliding tones). */
    meow() {
      tone(620, 0.16, 'sine', 0.09, 880);
      tone(880, 0.22, 'sine', 0.08, 520);
    },
    /** A power-up caught: a rising arpeggio. */
    power() {
      tone(523, 0.1, 'triangle', 0.1);
      setTimeout(() => tone(659, 0.1, 'triangle', 0.1), 70);
      setTimeout(() => tone(784, 0.16, 'triangle', 0.12), 140);
    },
    /** An order cleared: a short fanfare. */
    fanfare() {
      tone(523, 0.12, 'triangle', 0.12);
      setTimeout(() => tone(659, 0.12, 'triangle', 0.12), 100);
      setTimeout(() => tone(784, 0.12, 'triangle', 0.12), 200);
      setTimeout(() => tone(1046, 0.24, 'triangle', 0.14), 300);
    },
    /** Game over: three low notes. */
    gameOver() {
      tone(392, 0.25, 'triangle', 0.12, 370);
      setTimeout(() => tone(330, 0.25, 'triangle', 0.12, 310), 220);
      setTimeout(() => tone(262, 0.45, 'triangle', 0.14, 240), 440);
    },
    /** The fire crackle loop (a quiet filtered-noise loop, started once). */
    startFire() {
      if (muted) return;
      const c = ensure();
      if (!c || fireNode) return;
      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const g = c.createGain();
      g.gain.value = 0.05;
      src.connect(filter).connect(g).connect(c.destination);
      src.start();
      fireNode = { src, g };
    },
  };
}
