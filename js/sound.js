// Tüm sesler cihazda Web Audio ile üretilir (dosya yok, telif yok).
let ctx = null, master = null, verb = null, enabled = true;

export function setSoundEnabled(v) { enabled = !!v; }
export function soundEnabled() { return enabled; }

function ensure() {
  if (!enabled) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      // yapay yankı: cami kubbesi hissi
      verb = ctx.createConvolver();
      const len = ctx.sampleRate * 2.6;
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
      }
      verb.buffer = buf;
      const wet = ctx.createGain();
      wet.gain.value = 0.32;
      verb.connect(wet).connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

// iOS: ilk dokunuşta ses motorunu aç
export function unlockAudio() { ensure(); }

function bell(freq, at, { dur = 1.6, gain = 0.18, type = 'sine', partials = [1, 2.01, 3.0, 4.18], decay = 1 } = {}) {
  const c = ensure(); if (!c) return;
  const t0 = c.currentTime + at;
  partials.forEach((p, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = i === 0 ? type : 'sine';
    o.frequency.value = freq * p;
    o.detune.value = (Math.random() - 0.5) * 6;
    const pg = gain / (1 + i * 1.6);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(pg, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur * decay) / (1 + i * 0.7));
    o.connect(g);
    g.connect(master);
    g.connect(verb);
    o.start(t0);
    o.stop(t0 + dur + 0.1);
  });
}

function pad(freqs, at, dur, gain = 0.05) {
  const c = ensure(); if (!c) return;
  const t0 = c.currentTime + at;
  freqs.forEach((f) => {
    const o = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1400;
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(lp).connect(g);
    g.connect(master); g.connect(verb);
    o.start(t0); o.stop(t0 + dur + 0.1);
  });
}

const N = { D4: 293.66, A4: 440, D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880, B5: 987.77, D6: 1174.66, E6: 1318.5, Fs6: 1479.98, A6: 1760 };

export const sfx = {
  tap() { bell(N.A6, 0, { dur: 0.08, gain: 0.03, partials: [1] }); },
  prayer() {
    [N.D5, N.Fs5, N.A5, N.D6].forEach((f, i) => bell(f, i * 0.075, { dur: 1.8, gain: 0.16 }));
    bell(N.A6, 0.34, { dur: 1.2, gain: 0.05 });
  },
  kaza() {
    [N.A4, N.D5].forEach((f, i) => bell(f, i * 0.1, { dur: 1.3, gain: 0.12 }));
  },
  task() {
    bell(N.E6, 0, { dur: 0.45, gain: 0.1, partials: [1, 3.9] });
    bell(N.B5, 0.07, { dur: 0.6, gain: 0.08, partials: [1, 3.9] });
  },
  undo() { bell(N.D5, 0, { dur: 0.35, gain: 0.06, partials: [1] }); bell(N.A4, 0.08, { dur: 0.4, gain: 0.05, partials: [1] }); },
  fullDay() {
    pad([N.D4, N.A4, N.D5], 0, 3.6, 0.045);
    [N.D5, N.E5, N.Fs5, N.A5, N.B5, N.D6, N.E6, N.Fs6].forEach((f, i) => bell(f, 0.1 + i * 0.09, { dur: 2.4, gain: 0.13 }));
    for (let i = 0; i < 10; i++) bell([N.A6, N.Fs6, N.D6][i % 3] * (1 + (i % 2) * 0.5), 0.9 + i * 0.11, { dur: 0.9, gain: 0.025, partials: [1] });
  },
  badge() {
    pad([N.D4, N.Fs5 / 2, N.A4], 0, 2.8, 0.04);
    [N.A4, N.D5, N.Fs5, N.A5].forEach((f, i) => bell(f, i * 0.12, { dur: 1.6, gain: 0.12, type: 'triangle' }));
    [N.D6, N.Fs6, N.A6].forEach((f, i) => bell(f, 0.55 + i * 0.07, { dur: 1.4, gain: 0.07 }));
  },
  nudge() { bell(N.E6, 0, { dur: 0.9, gain: 0.12 }); bell(N.B5, 0.16, { dur: 1.2, gain: 0.12 }); },
  levelUp() {
    [N.D5, N.A5, N.D6, N.Fs6, N.A6].forEach((f, i) => bell(f, i * 0.1, { dur: 2, gain: 0.12 }));
  },
};

export function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch { /* desteklenmiyor */ } }
