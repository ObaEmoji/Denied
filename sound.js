// Denied - sound and vibration.
// Every sound is built live with the Web Audio API (layered tones, filtered noise, bell
// partials, a shared reverb and a limiter), so there are no audio files to download.
// game.js and online.js call these through SFX.name(...). If audio is blocked or missing,
// the calls quietly do nothing and the game keeps working.
(function () {
  "use strict";

  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);          // MIDI note -> frequency
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const panX = (x) => clamp((x / 1254 - 0.5) * 1.5, -0.75, 0.75); // board x -> stereo position

  function makeIR(ctx, secs) {
    const sr = ctx.sampleRate, len = Math.floor(sr * secs), ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let y = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const coef = 0.62 - 0.52 * Math.pow(t, 0.5);       // darker as the tail fades
        y += ((Math.random() * 2 - 1) * Math.pow(1 - t, 2.4) - y) * coef;
        d[i] = y * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
      }
    }
    return ir;
  }

  const SAT_CURVE = new Float32Array(2048);
  for (let i = 0; i < 2048; i++) SAT_CURVE[i] = Math.tanh(3 * (i / 1023.5 - 1)) / Math.tanh(3);
  function createEngine(ctx, level) {
    const sr = ctx.sampleRate;
    const master = ctx.createGain();
    master.gain.value = level == null ? 0.85 : level;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 5;
    comp.attack.value = 0.004; comp.release.value = 0.22;
    master.connect(comp); comp.connect(ctx.destination);
    const dry = ctx.createGain(); dry.connect(master);
    const conv = ctx.createConvolver(); conv.buffer = makeIR(ctx, 1.9);
    const wetBus = ctx.createGain(); wetBus.gain.value = 0.9;
    conv.connect(wetBus); wetBus.connect(master);

    // noise sources: white for air and sparks, brown for rumble
    const mk = (fn) => { const b = ctx.createBuffer(1, sr * 2, sr), d = b.getChannelData(0); fn(d); return b; };
    const white = mk((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    const brown = mk((d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });

    let T0 = 0;
    const now = () => ctx.currentTime + 0.012;

    // one "voice" = gain -> optional pan -> dry bus, plus a reverb send
    function vbus(pan, send) {
      const g = ctx.createGain();
      let last = g, p = null;
      if (ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = pan || 0; g.connect(p); last = p; }
      last.connect(dry);
      if (send) { const s = ctx.createGain(); s.gain.value = send; last.connect(s); s.connect(conv); }
      return { in: g, pan: p };
    }
    const dest = (o) => o.in;

    function tone(o, p) {
      const { t = 0, dur = 0.2, f = 440, f2 = null, vol = 0.2, a = 0.004, type = "sine", det = 0, lp = null, hold = 0, sat = 0 } = p;
      const s = T0 + t, osc = ctx.createOscillator();
      osc.type = type; osc.detune.value = det;
      osc.frequency.setValueAtTime(f, s);
      if (f2) osc.frequency.exponentialRampToValueAtTime(f2, s + dur * 0.9);
      const g = ctx.createGain(), pk = sat ? 1 : vol;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(pk, s + a);
      if (hold) g.gain.setValueAtTime(pk, s + a + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      let n = osc;
      if (lp) { const f1 = ctx.createBiquadFilter(); f1.type = "lowpass"; f1.frequency.value = lp; f1.Q.value = 0.7; osc.connect(f1); n = f1; }
      n.connect(g);
      if (sat) { // soft clip: a deep sine gains upper harmonics, so it is still heard on small speakers
        const ws = ctx.createWaveShaper(), post = ctx.createGain();
        ws.curve = SAT_CURVE; post.gain.value = vol;
        g.connect(ws); ws.connect(post); post.connect(dest(o));
      } else g.connect(dest(o));
      osc.start(s); osc.stop(s + dur + 0.05);
      return osc;
    }
    function noise(o, p) {
      const { t = 0, dur = 0.2, vol = 0.2, type = "bandpass", f = 1000, f2 = null, q = 1, a = 0.003, buf = "white" } = p;
      const s = T0 + t, src = ctx.createBufferSource();
      src.buffer = buf === "brown" ? brown : white; src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = type; flt.frequency.setValueAtTime(f, s);
      if (f2) flt.frequency.exponentialRampToValueAtTime(f2, s + dur);
      flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(vol, s + a);
      g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      src.connect(flt); flt.connect(g); g.connect(dest(o));
      src.start(s, rnd(0, 1.4)); src.stop(s + dur + 0.05);
    }
    // swelling noise (fades in, then out) for whooshes
    function swell(o, p) {
      const { t = 0, dur = 0.5, vol = 0.2, type = "bandpass", f = 500, f2 = 1500, f3 = null, q = 1.5, peak = 0.5, buf = "white" } = p;
      const s = T0 + t, src = ctx.createBufferSource();
      src.buffer = buf === "brown" ? brown : white; src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = type; flt.Q.value = q;
      flt.frequency.setValueAtTime(f, s);
      if (f3) { flt.frequency.exponentialRampToValueAtTime(f2, s + dur * peak); flt.frequency.exponentialRampToValueAtTime(f3, s + dur); }
      else flt.frequency.exponentialRampToValueAtTime(f2, s + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(vol, s + dur * peak);
      g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      src.connect(flt); flt.connect(g); g.connect(dest(o));
      src.start(s, rnd(0, 1.4)); src.stop(s + dur + 0.05);
      return flt;
    }
    // a struck bell: a few partials, higher ones die faster
    function bell(o, p) {
      const { t = 0, f = 880, dur = 1, vol = 0.1, inharm = false } = p;
      const R = inharm ? [[1, 1, 1], [2.76, 0.55, 0.6], [5.4, 0.3, 0.38], [8.93, 0.16, 0.22]]
                       : [[1, 1, 1], [2, 0.33, 0.6], [3.01, 0.17, 0.4], [4.2, 0.08, 0.25]];
      R.forEach(([r, a, d]) => tone(o, { t, f: f * r, dur: dur * d, vol: vol * a, a: 0.002 }));
    }

    const S = {};

    // ---- interface ----
    S.tap = () => { const o = vbus(0, 0);
      tone(o, { dur: 0.04, f: 1900, f2: 950, vol: 0.13, a: 0.001 });
      noise(o, { dur: 0.016, vol: 0.07, type: "highpass", f: 5000, a: 0.001 }); };
    S.select = () => { const o = vbus(0, 0.12);
      tone(o, { dur: 0.09, f: 660, f2: 880, vol: 0.17, type: "triangle", a: 0.003 }); };
    S.good = () => { const o = vbus(0, 0.22);
      tone(o, { dur: 0.1, f: 784, vol: 0.17, type: "triangle" });
      tone(o, { t: 0.07, dur: 0.2, f: 1175, vol: 0.17, type: "triangle" }); };
    S.bad = () => { const o = vbus(0, 0.15);
      tone(o, { dur: 0.26, f: 330, f2: 233, vol: 0.2, type: "triangle", lp: 1500 }); };
    S.turn = () => { const o = vbus(0, 0.38);
      bell(o, { f: hz(76), dur: 0.9, vol: 0.1 }); bell(o, { t: 0.12, f: hz(81), dur: 1.1, vol: 0.1 }); };
    S.join = () => { const o = vbus(0, 0.25);
      tone(o, { dur: 0.12, f: 659, vol: 0.18, type: "triangle" }); tone(o, { t: 0.09, dur: 0.2, f: 880, vol: 0.18, type: "triangle" }); };
    S.leave = () => { const o = vbus(0, 0.25);
      tone(o, { dur: 0.12, f: 880, vol: 0.18, type: "triangle" }); tone(o, { t: 0.09, dur: 0.22, f: 523, vol: 0.18, type: "triangle" }); };
    S.start = () => { const o = vbus(0, 0.5);
      bell(o, { f: hz(45), dur: 2.2, vol: 0.2, inharm: true });
      bell(o, { t: 0.02, f: hz(57), dur: 1.6, vol: 0.1, inharm: true });
      swell(o, { dur: 0.7, vol: 0.1, f: 200, f2: 2200, q: 1.2, peak: 0.9 });
      tone(o, { dur: 1.2, f: 45, f2: 40, vol: 0.2, a: 0.02, sat: 3 }); };

    // ---- dice and movement ----
    S.tick = () => { const o = vbus(rnd(-0.25, 0.25), 0.05), k = rnd(0.9, 1.12);
      noise(o, { dur: 0.03, vol: 0.22, f: 2400 * k, q: 6, a: 0.001 });
      tone(o, { dur: 0.045, f: 330 * k, f2: 170 * k, vol: 0.18, a: 0.001 }); };
    S.land = (n) => { const o = vbus(0, 0.1);
      tone(o, { dur: 0.26, f: 150, f2: 52, vol: 0.34, a: 0.002, sat: 3 });
      noise(o, { dur: 0.13, vol: 0.2, type: "lowpass", f: 1400, f2: 300, a: 0.001 });
      tone(o, { dur: 0.1, f: 320, f2: 140, vol: 0.22, a: 0.001, type: "triangle" });
      noise(o, { dur: 0.012, vol: 0.12, type: "highpass", f: 2600, a: 0.0008 });
      if (n === 1 || n === 6) { const w = vbus(0, 0.55);
        [84, 88, 91, 96].forEach((m, i) => bell(w, { t: 0.08 + i * 0.055, f: hz(m), dur: 0.9, vol: 0.05 })); } };
    S.step = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.08), k = rnd(0.92, 1.08);
      tone(o, { dur: 0.085, f: 560 * k, f2: 330 * k, vol: 0.28, a: 0.002 });
      noise(o, { dur: 0.035, vol: 0.14, f: 1500 * k, q: 3, a: 0.001 }); };
    S.enter = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.2);
      swell(o, { dur: 0.3, vol: 0.2, f: 300, f2: 1800, q: 1.2, peak: 0.8 });
      tone(o, { dur: 0.22, f: 280, f2: 760, vol: 0.15, type: "triangle" });
      tone(o, { t: 0.2, dur: 0.08, f: 900, f2: 500, vol: 0.16 }); };
    S.capture = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.3);
      tone(o, { dur: 0.36, f: 125, f2: 42, vol: 0.36, a: 0.002, sat: 3 });
      noise(o, { dur: 0.3, vol: 0.28, type: "lowpass", f: 2400, f2: 300, a: 0.001 });
      tone(o, { t: 0.05, dur: 0.38, f: 392, f2: 196, vol: 0.14, type: "triangle", lp: 1400 });
      tone(o, { dur: 0.16, f: 300, f2: 130, vol: 0.24, a: 0.001, type: "triangle" }); };

    // ---- danger and results ----
    S.alarm = () => { const o = vbus(0, 0.3);
      [0, 0.27].forEach((t) => {
        tone(o, { t, dur: 0.23, f: 233, vol: 0.15, type: "triangle", a: 0.01 });
        tone(o, { t, dur: 0.23, f: 237, vol: 0.12, type: "triangle", a: 0.01 }); });
      swell(o, { dur: 0.75, vol: 0.07, f: 220, f2: 2600, q: 1.5, peak: 0.95 });
      tone(o, { t: 0.52, dur: 0.4, f: 58, f2: 44, vol: 0.22, a: 0.01, sat: 3 }); };
    S.fall = () => { const o = vbus(0, 0.6);
      tone(o, { dur: 1.3, f: 72, f2: 28, vol: 0.5, a: 0.003, sat: 3 });
      noise(o, { dur: 1.5, vol: 0.3, type: "lowpass", f: 3000, f2: 150, a: 0.003 });
      [69, 66, 62, 57].forEach((m, i) => tone(o, { t: 0.2 + i * 0.25, dur: 0.6, f: hz(m), vol: 0.1, type: "triangle", lp: 1200 })); };
    S.win = () => { const o = vbus(0, 0.45);
      [60, 64, 67, 72].forEach((m, i) => [-7, 7].forEach((d) => tone(o, { t: i * 0.12, dur: 0.55, f: hz(m), vol: 0.07, type: "sawtooth", det: d, lp: 2300, a: 0.01 })));
      [64, 67, 72, 76].forEach((m) => [-6, 6].forEach((d) => tone(o, { t: 0.52, dur: 1.4, f: hz(m), vol: 0.06, type: "sawtooth", det: d, lp: 2000, a: 0.04 })));
      tone(o, { dur: 1.7, f: hz(36), vol: 0.22, a: 0.01, sat: 3 });
      [79, 84, 88, 91, 96].forEach((m, i) => bell(o, { t: 0.95 + i * 0.09, f: hz(m), dur: 1.3, vol: 0.07 })); };
    S.lose = () => { const o = vbus(0, 0.5);
      [64, 59, 55].forEach((m, i) => tone(o, { t: i * 0.3, dur: 0.9, f: hz(m), vol: 0.1, type: "triangle", lp: 1300, a: 0.02 })); };

    // ---- powers ----
    S.power = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.2);
      tone(o, { dur: 0.36, f: 150, f2: 900, vol: 0.11, type: "sawtooth", lp: 1600, a: 0.05 });
      swell(o, { dur: 0.36, vol: 0.12, f: 400, f2: 2500, q: 2, peak: 0.9 }); };

    S.fire = (x1, x2, ms) => { const d = (ms || 600) / 1000, p1 = panX(x1 == null ? 627 : x1), p2 = panX(x2 == null ? 627 : x2);
      const o = vbus(p1, 0.25);
      if (o.pan) { o.pan.pan.setValueAtTime(p1, T0); o.pan.pan.linearRampToValueAtTime(p2, T0 + d); }
      swell(o, { dur: d, vol: 0.22, f: 350, f2: 2600, q: 1.8, peak: 0.85 });
      tone(o, { dur: d, f: 70, f2: 120, vol: 0.12, a: 0.05, sat: 3 });
      for (let i = 0; i < 16; i++) noise(o, { t: rnd(0, d * 0.95), dur: 0.02, vol: rnd(0.03, 0.07), type: "highpass", f: 3200, a: 0.001 });
      noise(o, { t: d, dur: 0.6, vol: 0.4, type: "lowpass", f: 3200, f2: 200, a: 0.002 });
      tone(o, { t: d, dur: 0.55, f: 95, f2: 34, vol: 0.4, a: 0.002, sat: 3 });
      noise(o, { t: d, dur: 0.3, vol: 0.1, type: "highpass", f: 2000, a: 0.002 }); };
    S.bolt = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.5);
      [0, 0.115, 0.23, 0.345].forEach((t, i) => {
        const v = 0.45 - i * 0.07;
        noise(o, { t, dur: 0.06, vol: v, type: "highpass", f: 2500, a: 0.001 });
        tone(o, { t, dur: 0.17, f: 3500, f2: 180, vol: v * 0.38, type: "sawtooth", lp: 5000, a: 0.001 }); });
      noise(o, { t: 0.05, dur: 1.1, vol: 0.26, type: "lowpass", f: 500, f2: 110, a: 0.03, buf: "brown" });
      tone(o, { t: 0.46, dur: 0.28, f: 1500, f2: 400, vol: 0.1 }); };
    S.whirl = (x, ms) => { const d = (ms || 900) / 1000, o = vbus(-0.5, 0.3);
      if (o.pan) { o.pan.pan.setValueAtTime(-0.5, T0); o.pan.pan.linearRampToValueAtTime(0.5, T0 + d); }
      swell(o, { dur: d, vol: 0.2, f: 450, f2: 1900, f3: 600, q: 2.5, peak: 0.5 });
      swell(o, { dur: d, vol: 0.05, type: "highpass", f: 2500, f2: 3500, f3: 2500, q: 0.7, peak: 0.5 });
      tone(o, { dur: d, f: 520, f2: 880, vol: 0.03, a: d * 0.4 }); };
    S.raise = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.15);
      noise(o, { dur: 0.55, vol: 0.32, type: "lowpass", f: 160, f2: 320, a: 0.1, buf: "brown" });
      noise(o, { t: 0.3, dur: 0.3, vol: 0.2, type: "bandpass", f: 500, f2: 250, q: 1.2, a: 0.02 });
      tone(o, { dur: 0.55, f: 52, f2: 68, vol: 0.25, a: 0.1, sat: 3 });
      tone(o, { t: 0.34, dur: 0.06, f: 190, vol: 0.12 });
      noise(o, { t: 0.34, dur: 0.05, vol: 0.1, f: 900, q: 4, a: 0.001 });
      tone(o, { t: 0.42, dur: 0.28, f: 85, f2: 40, vol: 0.32, a: 0.002, sat: 3 }); };
    S.debris = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.1);
      for (let i = 0; i < 7; i++) { const t = rnd(0.02, 0.5);
        noise(o, { t, dur: 0.028, vol: rnd(0.07, 0.13), f: rnd(1800, 3200), q: 8, a: 0.001 });
        tone(o, { t, dur: 0.022, f: rnd(700, 1200), vol: 0.06, a: 0.001 }); } };
    S.crumble = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.2);
      noise(o, { dur: 0.5, vol: 0.22, f: 1100, f2: 300, q: 0.9, a: 0.01 });
      noise(o, { dur: 0.5, vol: 0.18, type: "lowpass", f: 300, f2: 90, a: 0.01, buf: "brown" });
      for (let i = 0; i < 9; i++) noise(o, { t: rnd(0, 0.45), dur: 0.03, vol: rnd(0.04, 0.08), f: rnd(1500, 3000), q: 8, a: 0.001 }); };
    S.clang = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.35);
      bell(o, { f: 520, dur: 1.3, vol: 0.14, inharm: true });
      noise(o, { dur: 0.025, vol: 0.2, type: "highpass", f: 3000, a: 0.001 }); };
    S.vine = (x) => { const o = vbus(panX(x == null ? 627 : x), 0.2);
      const f = swell(o, { dur: 0.65, vol: 0.19, f: 520, f2: 760, q: 4, peak: 0.5 });
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 9; lg.gain.value = 190; lfo.connect(lg); lg.connect(f.detune ? f.detune : f.frequency);
      lfo.start(T0); lfo.stop(T0 + 0.7);
      tone(o, { dur: 0.6, f: 220, f2: 520, vol: 0.05, type: "triangle", a: 0.1 });
      noise(o, { t: 0.35, dur: 0.3, vol: 0.05, type: "highpass", f: 4000, a: 0.05 }); };
    S.vinePull = () => { const o = vbus(0, 0.2);
      noise(o, { dur: 0.42, vol: 0.24, f: 1800, f2: 300, q: 2, a: 0.01 });
      tone(o, { dur: 0.36, f: 440, f2: 140, vol: 0.1, type: "sawtooth", lp: 900 }); };
    S.water = (x, ms) => { const d = (ms || 1100) / 1000, o = vbus(panX(x == null ? 627 : x), 0.3);
      swell(o, { dur: d, vol: 0.11, type: "bandpass", f: 1200, f2: 2600, q: 0.8, peak: 0.55 });
      for (let i = 0; i < 18; i++) { const f = rnd(400, 900);
        tone(o, { t: rnd(0, d * 0.9), dur: rnd(0.06, 0.1), f, f2: f * 1.8, vol: rnd(0.05, 0.1), a: 0.004 }); }
      noise(o, { t: d * 0.9, dur: 0.22, vol: 0.08, f: 3000, q: 0.8, a: 0.01 }); };
    S.heal = (kind, x) => { const o = vbus(panX(x == null ? 627 : x), 0.5);
      if (kind === "nature") {
        [60, 64, 67, 71].forEach((m) => tone(o, { dur: 1.1, f: hz(m), vol: 0.06, type: "triangle", a: 0.25, lp: 2400 }));
        bell(o, { t: 0.3, f: hz(88), dur: 0.9, vol: 0.05 });
      } else {
        [79, 83, 86, 91, 95].forEach((m, i) => bell(o, { t: i * 0.1, f: hz(m), dur: 0.9, vol: 0.05 }));
      } };
    S.zone = (kind, x) => { const o = vbus(panX(x == null ? 627 : x), 0.45);
      const set = { fire: [57, 60, 64, 69], water: [69, 72, 76, 81], air: [76, 79, 83, 88], earth: [48, 52, 55, 60] }[kind] || [60, 64, 67, 72];
      set.forEach((m, i) => {
        const t = i * 0.09;
        if (kind === "fire") tone(o, { t, dur: 0.4, f: hz(m), vol: 0.07, type: "sawtooth", lp: 1800, a: 0.01 });
        else if (kind === "earth") { tone(o, { t, dur: 0.35, f: hz(m), vol: 0.11, a: 0.002 }); tone(o, { t, dur: 0.12, f: hz(m) * 4, vol: 0.05, a: 0.001 }); }
        else if (kind === "air") { tone(o, { t, dur: 0.5, f: hz(m), vol: 0.06, type: "triangle", a: 0.03 }); noise(o, { t, dur: 0.3, vol: 0.03, type: "highpass", f: 4000, a: 0.05 }); }
        else bell(o, { t, f: hz(m), dur: 0.9, vol: 0.06 });
      });
      bell(o, { t: 0.36, f: hz(set[3] + 12), dur: 1.1, vol: 0.05 }); };
    S.full = () => { const o = vbus(0, 0.6);
      bell(o, { f: hz(60), dur: 2.2, vol: 0.16, inharm: true });
      bell(o, { t: 0.04, f: hz(67), dur: 1.8, vol: 0.1 });
      bell(o, { t: 0.08, f: hz(72), dur: 1.8, vol: 0.1 });
      [48, 55, 60, 64, 67, 72].forEach((m) => [-6, 6].forEach((d) => tone(o, { t: 0.1, dur: 2.2, f: hz(m), vol: 0.035, type: "sawtooth", det: d, lp: 1800, a: 0.45 })));
      swell(o, { dur: 0.9, vol: 0.1, f: 250, f2: 3000, q: 1.2, peak: 0.95 });
      [84, 88, 91, 96, 100].forEach((m, i) => bell(o, { t: 0.55 + i * 0.09, f: hz(m), dur: 1.4, vol: 0.06 }));
      tone(o, { t: 0.9, dur: 1.2, f: hz(36), f2: 34, vol: 0.2, a: 0.02, sat: 3 }); };

    // wrapper that starts every sound at "now"
    const E = {};
    Object.keys(S).forEach((k) => { E[k] = (...a) => { T0 = now(); S[k](...a); }; });
    E.setLevel = (v) => { master.gain.value = v; };
    return E;
  }

  // ---------- live wrapper used by the game ----------
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, eng = null;
  const LEVELS = [0.5, 0.85, 1.0];

  const SFX = {
    on: true, vibOn: true, volIdx: 1,
    unlock() {
      try {
        if (!AC) return;
        if (!ctx) {
          ctx = new AC({ latencyHint: "interactive" });
          eng = createEngine(ctx, LEVELS[SFX.volIdx]);
          const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); // iOS unlock
          s.buffer = b; s.connect(ctx.destination); s.start(0);
        }
        if (ctx.state !== "running") ctx.resume();
      } catch (e) {}
    },
    setVolume(i) { SFX.volIdx = i; if (eng) eng.setLevel(LEVELS[i]); },
    vib(p) { if (SFX.vibOn && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } },
  };
  ["tap", "select", "good", "bad", "turn", "join", "leave", "start", "tick", "land", "step", "enter", "capture", "alarm", "fall",
   "win", "lose", "power", "fire", "bolt", "whirl", "raise", "debris", "crumble", "clang", "vine", "vinePull", "water", "heal", "zone", "full"
  ].forEach((k) => {
    SFX[k] = (...a) => { if (!SFX.on || !eng || !ctx || ctx.state !== "running") return; try { eng[k](...a); } catch (e) {} };
  });

  ["pointerdown", "touchstart", "keydown"].forEach((ev) => addEventListener(ev, SFX.unlock, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ctx && ctx.state !== "running") try { ctx.resume(); } catch (e) {} });
  document.addEventListener("pointerdown", (e) => {
    const b = e.target && e.target.closest && e.target.closest("button");
    if (b && !b.disabled && !b.classList.contains("dice")) SFX.tap();
  }, true);

  // Sound / Volume / Vibration choices live in the same saved settings as the rest of the game.
  SFX.reload = () => {
    try {
      const st = JSON.parse(localStorage.getItem("denied_set") || "null") || {};
      SFX.on = st.snd !== 0; SFX.vibOn = st.vib !== 0;
      SFX.setVolume(st.vol == null ? 1 : clamp(+st.vol || 0, 0, 2));
    } catch (e) {}
  };
  SFX.reload();

  window.SFX = SFX;
  window.SFX_ENGINE = createEngine; // used by the offline sound check
})();
