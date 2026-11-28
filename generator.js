// The Box of Useful Implements: the pattern generator. No DOM, no LUNA. Classic script: sets
// globalThis.UsefulImplements. Everything is original: patterns are assembled at random (from a
// seed) out of the devices of odd-metre progressive metal, never copied from any recording.
//
// Times are in ticks at 960 per quarter note (480 per eighth), from the start of the pattern.
(() => {
  const PPQ = 960;
  const EIGHTH = PPQ / 2;
  const SIXTEENTH = PPQ / 4;

  // ---------- randomness: one seed, the same pattern every time ----------
  function rng(seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const r = {
      next,
      chance: (p) => next() < p,
      int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
      pick: (list) => list[Math.floor(next() * list.length)],
      weighted(entries) { // [[value, weight], ...]
        const total = entries.reduce((s, [, w]) => s + w, 0);
        let x = next() * total;
        for (const [value, w] of entries) { if ((x -= w) < 0) return value; }
        return entries[entries.length - 1][0];
      },
    };
    return r;
  }

  // ---------- D minor, with the dark colours: the flat second (Eb) and the tritone (Ab) ----------
  const NOTE = { D: 0, Eb: 1, E: 2, F: 3, G: 5, Ab: 6, A: 7, Bb: 8, C: 10 }; // semitones above D
  const BASS_ROOT = 26;   // D1
  const GUITAR_ROOT = 38; // D2 (drop-D low string)
  const DRUM = { kick: 36, snare: 38, rim: 37, hatClosed: 42, hatPedal: 44, hatOpen: 46, ride: 51, rideBell: 53, crash: 49, china: 52, tomFloor: 41, tomLow: 43, tomMid: 45, tomHigh: 48 };

  // ---------- metres ----------
  // Each scheme is a list of bars; a bar is [numerator, denominator, groups in eighths].
  const METRES = {
    'seven': { label: '7/8', bars: [[7, 8, [2, 2, 3]]] },
    'seven-b': { label: '7/8 (3+2+2)', bars: [[7, 8, [3, 2, 2]]] },
    'five-four': { label: '5/4', bars: [[5, 4, [3, 3, 2, 2]]] },
    'nine': { label: '9/8', bars: [[9, 8, [2, 2, 2, 3]]] },
    'eleven': { label: '11/8', bars: [[11, 8, [3, 3, 3, 2]]] },
    'thirteen': { label: '13/8', bars: [[13, 8, [3, 3, 3, 2, 2]]] },
    'seven-five': { label: '7/8 + 5/8', bars: [[7, 8, [2, 2, 3]], [5, 8, [3, 2]]] },
    'five-seven-four': { label: '5/4 + 7/8 + 4/4', bars: [[5, 4, [3, 3, 2, 2]], [7, 8, [2, 2, 3]], [4, 4, [2, 2, 2, 2]]] },
    'shrinking': { label: '9/8 > 8/8 > 7/8', bars: [[9, 8, [3, 3, 3]], [8, 8, [3, 3, 2]], [7, 8, [3, 2, 2]]] },
    'six-four-poly': { label: '6/4 against a 7 riff', bars: [[6, 4, [3, 3, 3, 3]]], riff: 7 },
    'four-poly': { label: '4/4 against a 5 riff', bars: [[4, 4, [2, 2, 2, 2]]], riff: 5 },
  };
  const AUTO_METRES = Object.keys(METRES);

  // Metric modulations: a note value of the old tempo becomes a note value of the new one.
  const MODULATIONS = {
    'dotted-quarter': { label: 'dotted quarter becomes quarter (×2/3)', factor: 2 / 3 },
    'quarter-to-dotted': { label: 'quarter becomes dotted quarter (×3/2)', factor: 3 / 2 },
    'dotted-eighth': { label: 'dotted eighth becomes quarter (×4/3)', factor: 4 / 3 },
    'quarter-to-dotted-eighth': { label: 'quarter becomes dotted eighth (×3/4)', factor: 3 / 4 },
  };

  const SECTIONS = {
    verse: { label: 'Verse', density: 0.35, ghosts: 0.35, fill: 0.5 },
    chorus: { label: 'Chorus', density: 0.8, ghosts: 0.2, fill: 0.7 },
    build: { label: 'Build', density: 0.6, ghosts: 0.5, fill: 0.9 },
    breakdown: { label: 'Breakdown', density: 0.5, ghosts: 0.1, fill: 0.4 },
    outro: { label: 'Outro', density: 0.7, ghosts: 0.2, fill: 0.3 },
  };

  const barTicks = ([num, den]) => num * (4 / den) * PPQ;

  // ---------- the whole pattern ----------
  function generate(options = {}) {
    const o = {
      seed: options.seed ?? 1,
      section: SECTIONS[options.section] ? options.section : 'verse',
      metre: options.metre ?? 'auto',
      bars: Math.max(2, Math.min(32, options.bars ?? 8)),
      bpm: Math.max(40, Math.min(240, options.bpm ?? 100)),
      modulation: options.modulation ?? 'none',
      complexity: Math.max(0, Math.min(1, options.complexity ?? 0.5)),
    };
    const r = rng(o.seed * 7919 + Object.keys(SECTIONS).indexOf(o.section) * 104729);
    const profile = SECTIONS[o.section];

    // Metre for each half: a modulation switches metre and tempo halfway.
    const metreKey = o.metre === 'auto' ? r.pick(AUTO_METRES) : (METRES[o.metre] ? o.metre : 'seven');
    const modKey = o.modulation === 'auto' ? r.pick(Object.keys(MODULATIONS)) : o.modulation;
    const mod = MODULATIONS[modKey];
    const halves = mod ? [Math.ceil(o.bars / 2), Math.floor(o.bars / 2)] : [o.bars];
    let secondMetre = metreKey;
    if (mod) {
      const others = AUTO_METRES.filter((k) => k !== metreKey);
      secondMetre = o.metre === 'auto' ? r.pick(others) : metreKey;
    }

    const bars = [];
    const tempos = [];
    let tick = 0;
    halves.forEach((count, half) => {
      const key = half === 0 ? metreKey : secondMetre;
      const scheme = METRES[key];
      const bpm = half === 0 ? o.bpm : Math.round(o.bpm * mod.factor * 100) / 100;
      tempos.push({ tick, bpm, label: half === 0 ? `${o.bpm} BPM` : `${mod.label}: ${Math.round(bpm * 10) / 10} BPM` });
      for (let i = 0; i < count; i++) {
        const [num, den, groups] = scheme.bars[i % scheme.bars.length];
        bars.push({ tick, num, den, groups, half, metre: key, riff: scheme.riff });
        tick += barTicks([num, den]);
      }
    });
    const length = tick;

    const parts = { drums: [], bass: [], guitar: [] };
    const riffs = halves.map((_, half) => makeRiff(r, o, profile, bars.filter((b) => b.half === half)));
    halves.forEach((_, half) => {
      const hb = bars.filter((b) => b.half === half);
      drums(r, o, profile, hb, parts.drums, half > 0, riffs[half]);
      bass(r, o, profile, hb, riffs[half], parts.bass);
      guitar(r, o, profile, hb, riffs[half], parts.guitar);
    });
    for (const list of Object.values(parts)) list.sort((a, b) => a.start - b.start || a.pitch - b.pitch);

    const metreLabel = METRES[metreKey].label + (mod ? `, then ${METRES[secondMetre].label}` : '');
    return {
      options: o, bars, tempos, length, parts,
      summary: `${SECTIONS[o.section].label} in D minor: ${metreLabel}${mod ? `; ${mod.label}` : ''}`,
    };
  }

  // ---------- Justine's riff: the cell bass and guitar share ----------
  // A cell of `len` eighths, as notes of 1 to 3 eighths, starting on D, mostly D with the dark colours.
  function makeRiff(r, o, profile, bars) {
    const fitsBar = bars[0].groups.reduce((s, g) => s + g, 0);
    const len = bars[0].riff ?? (r.chance(0.35 + o.complexity * 0.3) ? r.pick([5, 7, 9, 11].filter((n) => n !== fitsBar)) : fitsBar);
    const steps = [];
    let left = len;
    while (left > 0) {
      const d = Math.min(left, r.weighted([[1, 3 + profile.density * 4], [2, 4], [3, 2 - profile.density]]));
      steps.push(d);
      left -= d;
    }
    const palette = [[NOTE.D, 10], [12, 2], [NOTE.Eb, 2.5], [NOTE.F, 2.5], [NOTE.G, 2], [NOTE.Ab, 1 + o.complexity * 2], [NOTE.A, 1.2], [NOTE.C, 1.2], [NOTE.Bb, 0.8]];
    const notes = [];
    let at = 0;
    steps.forEach((d, i) => {
      let pitch;
      if (i === 0) pitch = NOTE.D;
      else if (i === steps.length - 1 && r.chance(0.6)) pitch = r.pick([NOTE.Eb, NOTE.Ab, NOTE.C, NOTE.F]); // lean back to D
      else pitch = r.weighted(palette);
      const rest = d >= 2 && r.chance(0.25 * (1 - profile.density)); // a gap gives the riff its bite
      notes.push({ at, dur: d, pitch, rest });
      at += d;
    });
    return { len, notes };
  }

  // Lay the riff end to end through the bars (it restarts with each half), ignoring bar lines
  // when its length differs from the bar: that is the polymeter.
  function riffEvents(r, riff, bars, vary) {
    const start = bars[0].tick;
    const end = bars[bars.length - 1].tick + barTicks([bars[bars.length - 1].num, bars[bars.length - 1].den]);
    const out = [];
    for (let cycle = 0, t = start; t < end; cycle++, t += riff.len * EIGHTH) {
      for (const n of riff.notes) {
        const s = t + n.at * EIGHTH;
        if (s >= end) break;
        let pitch = n.pitch;
        if (vary && cycle % 2 === 1 && n.at > 0 && r.chance(0.18)) pitch = r.pick([NOTE.Eb, NOTE.F, NOTE.G, NOTE.Ab, 12]);
        out.push({ start: s, length: Math.min(n.dur * EIGHTH, end - s), pitch, rest: n.rest, cycle, first: n.at === 0 });
      }
    }
    return out;
  }

  // ---------- Justine: bass ----------
  function bass(r, o, profile, bars, riff, out) {
    const sec = o.section;
    if (sec === 'breakdown') {
      // A low drone, re-struck with the kick's group starts, sliding to the flat second now and then.
      for (const bar of bars) {
        let t = bar.tick;
        bar.groups.forEach((g, gi) => {
          const p = gi === bar.groups.length - 1 && r.chance(0.3) ? NOTE.Eb : NOTE.D;
          out.push({ pitch: BASS_ROOT + p, start: t, length: g * EIGHTH - 20, velocity: gi === 0 ? 112 : 96 });
          t += g * EIGHTH;
        });
      }
      return;
    }
    for (const e of riffEvents(r, riff, bars, true)) {
      if (e.rest && sec !== 'chorus') continue;
      const staccato = sec === 'build' ? 0.5 : 0.92;
      out.push({ pitch: BASS_ROOT + e.pitch, start: e.start, length: Math.max(60, Math.round(e.length * staccato)), velocity: e.first ? 116 : 92 + Math.round(r.next() * 14) });
    }
  }

  // ---------- Eve: guitar ----------
  function guitar(r, o, profile, bars, riff, out) {
    const sec = o.section;
    const power = (root, start, length, velocity) => {
      // Root, fifth and octave; on the flat second and tritone the fifth stays diatonic-dark.
      for (const iv of [0, 7, 12]) out.push({ pitch: GUITAR_ROOT + root + iv, start, length, velocity: velocity - (iv ? 8 : 0) });
    };
    if (sec === 'verse') {
      // Sparse ringing figures: D with an added ninth or flat ninth, picked across the groups.
      const shapes = [[0, 7, 14, 15], [0, 7, 13, 17], [3, 10, 14, 19], [8, 15, 19, 22]];
      for (const bar of bars) {
        const shape = r.pick(shapes);
        let t = bar.tick, k = 0;
        for (const g of bar.groups) {
          for (let i = 0; i < g; i++, k++) {
            if (r.chance(0.55 + profile.density * 0.3)) out.push({ pitch: GUITAR_ROOT + 12 + shape[k % shape.length], start: t + i * EIGHTH, length: EIGHTH * 2, velocity: 70 + r.int(0, 18) });
          }
          t += g * EIGHTH;
        }
      }
      return;
    }
    if (sec === 'build') {
      // Palm-muted sixteenths on low D, accenting the riff's notes, rising in force.
      const start = bars[0].tick;
      const end = bars[bars.length - 1].tick + barTicks([bars[bars.length - 1].num, bars[bars.length - 1].den]);
      const accents = new Map(riffEvents(r, riff, bars, false).map((e) => [e.start, e.pitch]));
      for (let t = start; t < end; t += SIXTEENTH) {
        const rise = (t - start) / (end - start);
        const hit = accents.get(t);
        if (hit !== undefined) power(hit, t, SIXTEENTH * 2, 100 + Math.round(rise * 20));
        else out.push({ pitch: GUITAR_ROOT, start: t, length: SIXTEENTH - 20, velocity: 58 + Math.round(rise * 40) });
      }
      return;
    }
    if (sec === 'breakdown') {
      // Long dissonant chords: D against Eb, swelling over two bars at a time.
      for (let i = 0; i < bars.length; i += 2) {
        const a = bars[i], b = bars[Math.min(i + 1, bars.length - 1)];
        const len = b.tick + barTicks([b.num, b.den]) - a.tick;
        for (const iv of r.pick([[0, 13, 19], [0, 7, 13], [0, 6, 13]])) out.push({ pitch: GUITAR_ROOT + 12 + iv, start: a.tick, length: len - 30, velocity: 78 });
      }
      return;
    }
    // Chorus and outro: power chords locked to the bass riff, an octave and a bit up.
    for (const e of riffEvents(r, riff, bars, true)) {
      if (e.rest) continue;
      power(e.pitch % 12, e.start, Math.max(120, e.length - 30), e.first ? 112 : 100);
    }
    if (sec === 'outro') {
      const last = bars[bars.length - 1];
      power(NOTE.D, last.tick + barTicks([last.num, last.den]) - EIGHTH, EIGHTH * 8, 120);
    }
  }

  // ---------- Danielle: drums ----------
  // Grooves, not random hits: each distinct bar shape gets one groove, worked out once and
  // repeated, with small variations through each four-bar phrase and a fill to end it.
  function grooveFor(r, o, sec, bar) {
    const hits = [];
    const add = (at, pitch, vel) => hits.push({ at, pitch, vel });
    const starts = [];
    let t = 0;
    for (const g of bar.groups) { starts.push(t); t += g * EIGHTH; }
    const len = t;
    const kickInThrees = r.chance(0.35 + o.complexity * 0.4);
    const openOnLast = r.chance(0.5);

    // Time: hats, ride or the hat foot, depending on the section.
    for (let e = 0; e < len; e += EIGHTH) {
      const onGroup = starts.includes(e);
      if (sec === 'verse') add(e, e === len - EIGHTH && openOnLast ? DRUM.hatOpen : DRUM.hatClosed, onGroup ? 92 : 62);
      else if (sec === 'chorus' || sec === 'outro') add(e, onGroup ? DRUM.rideBell : DRUM.ride, onGroup ? 96 : 72);
      else if (sec === 'build') { add(e, DRUM.hatClosed, onGroup ? 96 : 76); add(e + SIXTEENTH, DRUM.hatClosed, 52); }
      else if (sec === 'breakdown' && e % (2 * EIGHTH) === 0) add(e, DRUM.hatPedal, 72); // a steady pulse across the odd bar
    }

    if (sec === 'breakdown') {
      // Tribal: floor tom and kick on each group start, a fixed figure on the rack toms between.
      const figure = bar.groups.map((g) => Array.from({ length: g - 1 }, () => r.weighted([[DRUM.tomHigh, 3], [DRUM.tomMid, 3], [0, 2]])));
      starts.forEach((s, gi) => {
        add(s, DRUM.tomFloor, gi === 0 ? 118 : 104); add(s, DRUM.kick, gi === 0 ? 112 : 96);
        figure[gi].forEach((tom, k) => { if (tom) add(s + (k + 1) * EIGHTH, tom, 82); });
        if (o.complexity > 0.5 && gi % 2 === 1) add(s + SIXTEENTH * 3, DRUM.tomMid, 64);
      });
      const mid = starts[Math.floor(starts.length / 2)];
      add(mid, DRUM.snare, 104); // one backbeat in the middle of the bar holds it together
      return { hits, len, starts };
    }

    // Kick and snare on the group starts. Verses are half-time: one snare near the middle of the
    // bar. Elsewhere they alternate, kick-snare-kick, which is what makes an odd bar groove.
    const snareAt = new Set();
    if (sec === 'verse') {
      const mid = starts.reduce((best, s) => (Math.abs(s - len / 2) < Math.abs(best - len / 2) ? s : best), starts[1] ?? 0);
      starts.forEach((s, gi) => { if (s === mid) snareAt.add(s); else add(s, DRUM.kick, gi === 0 ? 112 : 92); });
    } else {
      starts.forEach((s, gi) => { if (gi % 2 === 1) snareAt.add(s); else add(s, DRUM.kick, gi === 0 ? 118 : 104); });
      // With an odd number of groups, the last snare goes on the bar's final eighth: in 7/8 that
      // makes kick, snare, kick, snare.
      if (starts.length > 2 && starts.length % 2 === 1 && len - EIGHTH > starts[starts.length - 1]) snareAt.add(len - EIGHTH);
    }
    for (const s of snareAt) { add(s, DRUM.snare, 114); hits.splice(hits.findIndex((h) => h.at === s && h.pitch === DRUM.kick) >>> 0, hits.some((h) => h.at === s && h.pitch === DRUM.kick) ? 1 : 0); }
    // Groups of three push the kick on their last eighth.
    if (kickInThrees && sec !== 'verse') bar.groups.forEach((g, gi) => { if (g === 3 && !snareAt.has(starts[gi] + 2 * EIGHTH) && !snareAt.has(starts[gi])) add(starts[gi] + 2 * EIGHTH, DRUM.kick, 94); });
    // Ghost notes: fixed places, so they are part of the groove.
    const ghostCount = Math.round((sec === 'verse' ? 3 : 2) * (0.4 + o.complexity));
    const candidates = [];
    for (let e = 0; e < len; e += SIXTEENTH) if (e % EIGHTH !== 0 && !snareAt.has(e + SIXTEENTH)) candidates.push(e);
    for (const s of snareAt) if (s >= SIXTEENTH) candidates.unshift(s - SIXTEENTH); // the drag into the backbeat
    for (let k = 0; k < ghostCount && candidates.length; k++) add(candidates.splice(k === 0 ? 0 : r.int(0, candidates.length - 1), 1)[0], DRUM.snare, 32 + r.int(0, 8));
    return { hits, len, starts };
  }

  // A fill over the end of the bar, from a grouping idea, landing on the next downbeat.
  function fillFor(r, o, sec, bar, starts, len) {
    const lastGroups = o.complexity > 0.55 && starts.length > 2 ? 2 : 1;
    const from = starts[starts.length - lastGroups];
    const span = len - from;
    const hits = [];
    const kind = sec === 'build' ? 'snare-roll' : r.weighted([['descend', 3], ['threes', 2 + o.complexity * 3], ['sextuplets', 1 + o.complexity * 2]]);
    const toms = [DRUM.tomHigh, DRUM.tomMid, DRUM.tomLow, DRUM.tomFloor];
    if (kind === 'descend') {
      const n = span / SIXTEENTH;
      for (let k = 0; k < n; k++) {
        hits.push({ at: from + k * SIXTEENTH, pitch: toms[Math.min(3, Math.floor((k / n) * 4))], vel: 88 + Math.round((k / n) * 30) });
        if (k % 2 === 0) hits.push({ at: from + k * SIXTEENTH, pitch: DRUM.kick, vel: 90 });
      }
    } else if (kind === 'threes') {
      // Snare, tom, kick, over and over on sixteenths: a three against the pulse.
      const cell = r.pick([[DRUM.snare, DRUM.tomHigh, DRUM.kick], [DRUM.tomHigh, DRUM.tomMid, DRUM.kick], [DRUM.snare, DRUM.tomFloor, DRUM.kick]]);
      for (let k = 0; k * SIXTEENTH < span; k++) hits.push({ at: from + k * SIXTEENTH, pitch: cell[k % 3], vel: k % 3 === 0 ? 112 : 88 });
    } else if (kind === 'sextuplets') {
      const step = PPQ / 6;
      for (let k = 0; k * step < span; k++) {
        const tom = toms[Math.floor(k / 3) % 4];
        hits.push({ at: from + Math.round(k * step), pitch: k % 3 === 0 ? tom : (k % 3 === 1 ? DRUM.snare : tom), vel: k % 3 === 0 ? 110 : 70 });
      }
    } else { // build: a snare roll in sixteenths getting louder
      for (let k = 0; k * SIXTEENTH < span; k++) hits.push({ at: from + k * SIXTEENTH, pitch: DRUM.snare, vel: 70 + Math.round((k * SIXTEENTH / span) * 50) });
    }
    return { from, hits };
  }

  function drums(r, o, profile, bars, out, afterModulation, riff) {
    const sec = o.section;
    const hit = (pitch, start, velocity, length = SIXTEENTH) => out.push({ pitch, start, length, velocity: Math.max(1, Math.min(127, Math.round(velocity))) });
    const grooves = new Map();
    const startTick = bars[0].tick;
    const endTick = bars[bars.length - 1].tick + barTicks([bars[bars.length - 1].num, bars[bars.length - 1].den]);
    const fills = [];
    // Lock the kick to the riff's longer notes in the heavy sections.
    const lockToRiff = (sec === 'chorus' || sec === 'outro') && riff;
    const riffKicks = lockToRiff ? riffEvents(r, riff, bars, false).filter((e) => !e.rest && (e.first || e.length >= 2 * EIGHTH)).map((e) => e.start) : [];

    bars.forEach((bar, bi) => {
      const key = `${bar.num}/${bar.den}:${bar.groups.join('')}`;
      if (!grooves.has(key)) grooves.set(key, grooveFor(r, o, sec, bar));
      const g = grooves.get(key);
      const pos = bi % 4;
      const fillHere = (pos === 3 || bi === bars.length - 1) && sec !== 'verse' || (sec === 'verse' && pos === 3 && bi % 8 === 7);
      const fill = fillHere ? fillFor(r, o, sec, bar, g.starts, g.len) : undefined;
      const progress = (bar.tick - startTick) / (endTick - startTick);
      const lift = sec === 'build' ? 0.8 + progress * 0.35 : 1;
      for (const h of g.hits) if (!fill || h.at < fill.from) hit(h.pitch, bar.tick + h.at, h.vel * lift);
      // Variation: the second and fourth bars of a phrase add a kick pickup into the last group.
      if (pos % 2 === 1 && sec !== 'breakdown' && g.starts.length > 1 && (!fill || g.starts[g.starts.length - 1] < fill.from)) hit(DRUM.kick, bar.tick + g.starts[g.starts.length - 1] - SIXTEENTH, 86);
      // The build's second half doubles the kick on every eighth.
      if (sec === 'build' && progress >= 0.5) for (let e = 0; e < (fill ? fill.from : g.len); e += EIGHTH) hit(DRUM.kick, bar.tick + e, 92 * lift);
      if (fill) { for (const h of fill.hits) hit(h.pitch, bar.tick + h.at, h.vel); fills.push([bar.tick + fill.from, bar.tick + g.len]); }
      // A crash on each phrase's downbeat (and after the modulation), with the kick.
      const phraseStart = pos === 0 && (bi > 0 || sec !== 'verse' || afterModulation);
      if (phraseStart) { hit(bi > 0 && o.complexity > 0.6 && r.chance(0.4) ? DRUM.china : DRUM.crash, bar.tick, 112, EIGHTH * 4); }
    });
    const inFill = (t) => fills.some(([a, b]) => t >= a && t < b);
    for (const t of riffKicks) if (!inFill(t) && !out.some((n) => n.pitch === DRUM.kick && Math.abs(n.start - t) < SIXTEENTH)) hit(DRUM.kick, t, 98);
    // A polyrhythm on the bell: every three eighths, straight through the bar lines.
    if ((sec === 'chorus' || sec === 'outro') && o.complexity > 0.6) for (let t = startTick; t < endTick; t += 3 * EIGHTH) if (!inFill(t)) hit(DRUM.rideBell, t, 100);
    if (sec === 'outro') {
      hit(DRUM.crash, endTick, 124, PPQ * 4); hit(DRUM.china, endTick, 110, PPQ * 4); hit(DRUM.kick, endTick, 124);
    }
    // One hit per drum per moment.
    const seen = new Set();
    for (let k = out.length - 1; k >= 0; k--) { const id = `${out[k].pitch}@${out[k].start}`; if (seen.has(id)) out.splice(k, 1); else seen.add(id); }
  }

  globalThis.UsefulImplements = { PPQ, METRES, MODULATIONS, SECTIONS, DRUM, generate, barTicks };
})();
