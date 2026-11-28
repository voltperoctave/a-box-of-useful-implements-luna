// The Box of Useful Implements: a small preview player with built-in sounds, so a pattern can be
// heard before it goes to LUNA. Classic script: sets globalThis.UsefulImplementsSynth.
(() => {
  const DRUM = () => globalThis.UsefulImplements.DRUM;
  let ctx, master, noiseBuffer, scheduled = [], playing;

  function setup() {
    if (ctx) return;
    ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = 0.7;
    master.connect(comp).connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const track = (node) => { scheduled.push(node); return node; };
  const env = (g, t, peak, attack, decay) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); };
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  function noise(t, dur, type, freq, q, peak, decay) {
    const src = track(ctx.createBufferSource()); src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, peak, 0.002, decay);
    src.connect(f).connect(g).connect(master);
    src.start(t); src.stop(t + Math.max(dur, decay) + 0.05);
  }
  function tone(t, type, from, to, peak, decay, sweep = 0.05) {
    const o = track(ctx.createOscillator()); o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + sweep);
    const g = ctx.createGain(); env(g, t, peak, 0.002, decay);
    o.connect(g).connect(master); o.start(t); o.stop(t + decay + 0.05);
  }

  function drum(pitch, t, vel) {
    const v = vel / 127, k = DRUM();
    switch (pitch) {
      case k.kick: tone(t, 'sine', 150, 42, 0.9 * v, 0.35, 0.08); break;
      case k.snare: noise(t, 0.2, 'bandpass', 1900, 0.8, 0.6 * v, 0.18); tone(t, 'triangle', 220, 160, 0.35 * v, 0.1); break;
      case k.rim: tone(t, 'square', 1700, 1500, 0.2 * v, 0.03); break;
      case k.hatClosed: case k.hatPedal: noise(t, 0.05, 'highpass', 7500, 0.7, 0.25 * v, 0.05); break;
      case k.hatOpen: noise(t, 0.3, 'highpass', 7000, 0.7, 0.22 * v, 0.28); break;
      case k.ride: noise(t, 0.4, 'bandpass', 6500, 1.5, 0.12 * v, 0.4); break;
      case k.rideBell: tone(t, 'sine', 2350, 2350, 0.12 * v, 0.5); noise(t, 0.3, 'bandpass', 6500, 1.5, 0.08 * v, 0.3); break;
      case k.crash: noise(t, 1.4, 'highpass', 4500, 0.5, 0.32 * v, 1.4); break;
      case k.china: noise(t, 1.2, 'bandpass', 3800, 0.9, 0.28 * v, 1.1); break;
      default: { // toms
        const base = { [k.tomFloor]: 85, [k.tomLow]: 105, [k.tomMid]: 135, [k.tomHigh]: 175 }[pitch] ?? 120;
        tone(t, 'sine', base * 1.6, base, 0.75 * v, 0.42, 0.06);
      }
    }
  }

  function bassNote(pitch, t, dur, vel) {
    const o = track(ctx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = hz(pitch);
    const sub = track(ctx.createOscillator()); sub.type = 'sine'; sub.frequency.value = hz(pitch);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(380, t + 0.25);
    const g = ctx.createGain(); const peak = 0.32 * (vel / 127);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.setValueAtTime(peak, t + Math.max(0.01, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
    o.connect(f); sub.connect(f); f.connect(g).connect(master);
    for (const x of [o, sub]) { x.start(t); x.stop(t + dur + 0.1); }
  }

  let shaper;
  function guitarNote(pitch, t, dur, vel, drive) {
    if (!shaper) {
      shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 6); }
      shaper.curve = curve;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200;
      const out = ctx.createGain(); out.gain.value = 0.16;
      shaper.connect(f).connect(out).connect(master);
    }
    const g = ctx.createGain(); const peak = (drive ? 0.5 : 0.22) * (vel / 127);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.setValueAtTime(peak, t + Math.max(0.01, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    for (const detune of [-6, 6]) {
      const o = track(ctx.createOscillator()); o.type = drive ? 'sawtooth' : 'triangle'; o.frequency.value = hz(pitch); o.detune.value = detune;
      o.connect(g); o.start(t); o.stop(t + dur + 0.12);
    }
    if (drive) g.connect(shaper);
    else { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; g.connect(f).connect(master); }
  }

  /** Seconds from the pattern's start for a generator tick, through its tempo changes. */
  function secondsAt(pattern, tick) {
    let s = 0;
    const t = pattern.tempos;
    for (let i = 0; i < t.length; i++) {
      const from = t[i].tick, to = i + 1 < t.length ? Math.min(t[i + 1].tick, tick) : tick;
      if (to <= from) break;
      s += ((to - from) / 960) * (60 / t[i].bpm);
    }
    return s;
  }

  function stop() {
    for (const n of scheduled) { try { n.stop(); } catch { /* already done */ } }
    scheduled = [];
    if (playing?.timer) clearTimeout(playing.timer);
    playing = undefined;
  }

  /** Play a pattern from the start; `parts` picks which. Returns { startedAt, duration }. */
  function play(pattern, { parts = ['drums', 'bass', 'guitar'], loop = false, transpose = {} } = {}) {
    const tb = transpose.bass ?? 0, tg = transpose.guitar ?? 0;
    setup();
    stop();
    if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime + 0.08;
    const duration = secondsAt(pattern, pattern.length);
    const drive = pattern.options.section !== 'verse';
    const at = (tick) => t0 + secondsAt(pattern, tick);
    if (parts.includes('drums')) for (const n of pattern.parts.drums) drum(n.pitch, at(n.start), n.velocity);
    if (parts.includes('bass')) for (const n of pattern.parts.bass) bassNote(n.pitch + tb, at(n.start), at(n.start + n.length) - at(n.start), n.velocity);
    if (parts.includes('guitar')) for (const n of pattern.parts.guitar) guitarNote(n.pitch + tg, at(n.start), at(n.start + n.length) - at(n.start), n.velocity, drive);
    playing = { t0, duration, loop, pattern, parts, transpose };
    playing.timer = setTimeout(() => {
      if (playing?.loop) play(pattern, { parts, loop: true, transpose });
      else stop();
      onEnd?.();
    }, duration * 1000 + 100);
    return playing;
  }

  let onEnd;
  /** Where playback is, as a fraction of the pattern, or undefined when stopped. */
  function position() {
    if (!playing) return undefined;
    const s = ctx.currentTime - playing.t0;
    if (s < 0) return 0;
    // Back from seconds to ticks, through the tempo changes.
    const p = playing.pattern, t = p.tempos;
    let left = s, tick = 0;
    for (let i = 0; i < t.length; i++) {
      const end = i + 1 < t.length ? t[i + 1].tick : p.length;
      const segSecs = ((end - t[i].tick) / 960) * (60 / t[i].bpm);
      if (left <= segSecs) { tick = t[i].tick + (left / (60 / t[i].bpm)) * 960; break; }
      left -= segSecs; tick = end;
    }
    return Math.min(1, tick / p.length);
  }

  globalThis.UsefulImplementsSynth = { play, stop, position, secondsAt, isPlaying: () => !!playing, onEnded: (fn) => { onEnd = fn; } };
})();
