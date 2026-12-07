// Senja Soccer — tiny synthesized sound effects with WebAudio. No audio files:
// every sound is an oscillator or filtered noise, so the game stays offline and
// dependency-free. Everything is guarded: no AudioContext, no crash.
export function createAudio() {
  let ctx = null;
  let enabled = true;
  let cheerNodes = [];

  function ac() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function unlock() {
    const c = ac();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!enabled) return;
    const c = ac();
    if (!c) return;
    try {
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
    } catch {
      /* ignore */
    }
  }

  function noise(dur, gain, filterFreq) {
    if (!enabled) return;
    const c = ac();
    if (!c) return;
    try {
      const t = c.currentTime;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq || 1200;
      filter.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(gain || 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter).connect(g).connect(c.destination);
      src.start(t);
    } catch {
      /* ignore */
    }
  }

  return {
    unlock,
    kick(power) {
      tone(150 + power * 60, 0.09, 'sine', 0.22, 55);
      noise(0.06, 0.08, 900);
    },
    pass() {
      tone(320, 0.06, 'triangle', 0.08, 240);
    },
    whistle(long) {
      // Two-peep referee whistle: a bright square wave with a fast tremolo.
      const c = ac();
      if (!enabled || !c) return;
      try {
        const peeps = long ? [0, 0.45, 0.9] : [0];
        for (const off of peeps) {
          const t = c.currentTime + off;
          const osc = c.createOscillator();
          const g = c.createGain();
          const lfo = c.createOscillator();
          const lfoGain = c.createGain();
          osc.type = 'square';
          osc.frequency.value = 2350;
          lfo.type = 'sine';
          lfo.frequency.value = 32;
          lfoGain.gain.value = 500;
          lfo.connect(lfoGain).connect(osc.frequency);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
          g.gain.setValueAtTime(0.09, t + 0.28);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
          osc.connect(g).connect(c.destination);
          osc.start(t);
          osc.stop(t + 0.4);
          lfo.start(t);
          lfo.stop(t + 0.4);
        }
      } catch {
        /* ignore */
      }
    },
    goalCheer() {
      noise(1.8, 0.22, 900);
      tone(523, 0.5, 'triangle', 0.1, 784);
      tone(659, 0.5, 'triangle', 0.1, 988);
      tone(784, 0.7, 'triangle', 0.1, 1046);
    },
    click() {
      tone(660, 0.05, 'triangle', 0.07);
    },
    setEnabled(v) {
      enabled = v;
      if (!v) {
        for (const n of cheerNodes) {
          try {
            n.stop();
          } catch {
            /* ignore */
          }
        }
        cheerNodes = [];
      }
    },
  };
}
