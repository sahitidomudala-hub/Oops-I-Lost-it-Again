// All sound is synthesised. play(name) works live; render() rebuilds a logged session offline.
(function (root) {
  let ctx,
    master,
    muted = false,
    musicOn = false,
    nextNote = 0,
    noteIndex = 0,
    tempo = 1;
  const log = [];
  const f = (n) => 440 * 2 ** ((n - 69) / 12);

  function tone(c, out, t, freq, dur, { type = 'sine', vol = 0.2, to, attack = 0.005 } = {}) {
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  function noise(c, out, t, dur, { vol = 0.2, freq = 1200, q = 1, type = 'bandpass' } = {}) {
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(),
      k = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = b;
    k.type = type;
    k.frequency.value = freq;
    k.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(k).connect(g).connect(out);
    s.start(t);
  }

  const SOUNDS = {
    step: (c, o, t) => noise(c, o, t, 0.05, { vol: 0.06, freq: 420 }),
    tok: (c, o, t) => {
      tone(c, o, t, 330, 0.09, { type: 'triangle', vol: 0.3, to: 170 });
      noise(c, o, t, 0.03, { vol: 0.14, freq: 1800 });
    },
    grab: (c, o, t) => {
      tone(c, o, t, f(76), 0.1, { type: 'triangle', vol: 0.18 });
      tone(c, o, t + 0.07, f(81), 0.14, { type: 'triangle', vol: 0.18 });
    },
    alert: (c, o, t) => {
      for (let i = 0; i < 2; i++) {
        tone(c, o, t + i * 0.16, f(84), 0.13, { vol: 0.1 });
        tone(c, o, t + i * 0.16, f(88), 0.13, { vol: 0.08 });
      }
    },
    amma: (c, o, t) => {
      [76, 79, 83, 79, 76, 79, 83].forEach((n, i) =>
        tone(c, o, t + i * 0.1, f(n), 0.11, { type: 'square', vol: 0.05 }),
      );
    },
    good: (c, o, t) => {
      [72, 76, 79].forEach((n, i) => tone(c, o, t + i * 0.06, f(n), 0.18, { type: 'triangle', vol: 0.17 }));
    },
    bad: (c, o, t) => {
      tone(c, o, t, 170, 0.2, { type: 'sawtooth', vol: 0.09, to: 100 });
    },
    miss: (c, o, t) => {
      [67, 63, 58].forEach((n, i) => tone(c, o, t + i * 0.1, f(n), 0.18, { type: 'triangle', vol: 0.15 }));
    },
    hit: (c, o, t) => {
      tone(c, o, t, 210, 0.07, { type: 'square', vol: 0.08, to: 130 });
    },
    say: (c, o, t) => {
      [330, 420, 360].forEach((n, i) =>
        tone(c, o, t + i * 0.08, n, 0.09, { type: 'sawtooth', vol: 0.05, to: n * 1.15 }),
      );
      tone(c, o, t + 0.25, f(88), 0.25, { vol: 0.12 });
    },
    horn: (c, o, t) => {
      for (const d of [0, 0.26]) {
        tone(c, o, t + d, 392, 0.2, { type: 'sawtooth', vol: 0.11, attack: 0.02 });
        tone(c, o, t + d, 494, 0.2, { type: 'sawtooth', vol: 0.11, attack: 0.02 });
      }
    },
    empty: (c, o, t) => {
      tone(c, o, t, 240, 0.12, { type: 'triangle', vol: 0.15, to: 190 });
    },
    found: (c, o, t) => {
      [79, 83, 86, 91].forEach((n, i) => tone(c, o, t + i * 0.055, f(n), 0.22, { type: 'triangle', vol: 0.17 }));
    },
    tick: (c, o, t) => tone(c, o, t, 1100, 0.04, { type: 'square', vol: 0.04 }),
    win: (c, o, t) => {
      [67, 72, 76, 79, 84].forEach((n, i) => tone(c, o, t + i * 0.1, f(n), 0.4, { type: 'triangle', vol: 0.18 }));
    },
    lose: (c, o, t) => {
      [64, 62, 59, 52].forEach((n, i) => tone(c, o, t + i * 0.2, f(n), 0.32, { type: 'triangle', vol: 0.18 }));
    },
    tape: (c, o, t) => {
      for (let i = 0; i < 9; i++)
        tone(c, o, t + i * 0.05, 900 + (i % 3) * 420, 0.05, { type: 'square', vol: 0.035, to: 300 });
      noise(c, o, t, 0.35, { vol: 0.16, freq: 3200, q: 0.4 });
      tone(c, o, t, 90, 0.3, { type: 'sawtooth', vol: 0.05, to: 400 });
    },
    freeze: (c, o, t) => {
      noise(c, o, t, 0.28, { vol: 0.5, freq: 160, q: 0.6 });
      tone(c, o, t, 150, 0.35, { vol: 0.5, to: 42 });
      tone(c, o, t, 98, 0.7, { type: 'sawtooth', vol: 0.13 });
      tone(c, o, t, 104, 0.7, { type: 'sawtooth', vol: 0.1 });
    },
    click: (c, o, t) => tone(c, o, t, 600, 0.05, { type: 'triangle', vol: 0.14 }),
    pluck: (c, o, t, n) => {
      tone(c, o, t, f(n), 0.3, { type: 'triangle', vol: 0.055 });
      tone(c, o, t, f(n) * 2, 0.1, { vol: 0.02 });
    },
    bass: (c, o, t, n) => tone(c, o, t, f(n), 0.26, { type: 'triangle', vol: 0.1 }),
    shaker: (c, o, t) => noise(c, o, t, 0.04, { vol: 0.025, freq: 6500 }),
  };

  // Original bouncy loop, eighth notes.
  const TUNE = [
    72, 0, 76, 79, 0, 81, 79, 76, 74, 0, 77, 81, 0, 79, 77, 74, 72, 0, 76, 79, 84, 0, 81, 79, 77, 76, 74, 71, 72, 0, 67,
    0,
  ];
  const BASS = [48, 48, 50, 50, 48, 45, 43, 48];

  function start() {
    if (ctx) {
      ctx.resume && ctx.resume();
      return;
    }
    const A = root.AudioContext || root.webkitAudioContext;
    if (!A) return;
    ctx = new A();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1.7;
    master.connect(ctx.destination);
  }
  function play(name, arg, when) {
    log.push({ name, arg, at: when == null ? root.performance.now() / 1000 : when });
    if (ctx && ctx.state === 'running') SOUNDS[name](ctx, master, ctx.currentTime + 0.005, arg);
  }
  // Called every frame with game time so music follows the pace of the morning.
  function music(on, speed = 1) {
    if (on && !musicOn) {
      nextNote = 0;
    }
    musicOn = on;
    tempo = speed;
  }
  function tick(dt) {
    if (!musicOn) return;
    nextNote -= dt;
    if (nextNote > 0) return;
    nextNote += 0.2 / tempo;
    const i = noteIndex++,
      n = TUNE[i % 32];
    if (n) play('pluck', n);
    if (i % 4 === 0) play('bass', BASS[Math.floor(i / 4) % 8]);
    if (i % 2) play('shaker');
  }
  function toggle() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 1.7;
    return muted;
  }

  async function render(events, seconds) {
    const c = new OfflineAudioContext(1, Math.ceil(seconds * 44100), 44100),
      g = c.createGain();
    g.gain.value = 1.3;
    g.connect(c.destination);
    for (const e of events) if (e.at >= 0 && e.at < seconds) SOUNDS[e.name](c, g, e.at, e.arg);
    return (await c.startRendering()).getChannelData(0);
  }
  root.Sound = {
    start,
    play,
    music,
    tick,
    toggle,
    render,
    log,
    get muted() {
      return muted;
    },
  };
})(this);
