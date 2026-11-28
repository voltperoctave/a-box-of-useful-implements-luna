// The Box of Useful Implements: the LUNA side. Classic script: sets globalThis.UsefulImplementsLuna.
// Writes a generated pattern into the open session: the tempo and metre changes (so LUNA's grid
// follows the metric modulation), then one MIDI clip each on new tracks for Danielle, Justine
// and Eve, from a chosen bar (the playhead's, unless you type another).
(() => {
  const ADD_ON_ID = 'com.eventfieldaudio.usefulimplements.luna';
  const PPQ = 960; // the generator's ticks per quarter note
  // `shift`: semitones added on the way into LUNA. Justine goes up an octave. Danielle stays on the
  // General MIDI drum map (kick 36, snare 38), which Superior Drummer 3's default map follows.
  const PARTS = [
    { key: 'drums', name: 'Danielle', role: 'drums', shift: 0 },
    { key: 'bass', name: 'Justine', role: 'bass', shift: 12 },
    { key: 'guitar', name: 'Eve', role: 'guitar', shift: 0 },
  ];

  const lunaPerGen = () => Luna.TICKS_PER_BEAT / PPQ; // LUNA ticks per generator tick

  /** The bar to start at: the playhead's bar, or the next one if the playhead is inside a bar. */
  function startBar(session) {
    const t = session.musical.timeline;
    const tick = session.transport.tick ?? 0;
    const at = t.barBeat(tick);
    return at.beat === 1 && (at.tick ?? 0) === 0 ? at.bar : at.bar + 1;
  }

  // ---------- conductor: a Standard MIDI File with tempo and time signature events ----------
  function vlq(value) {
    const bytes = [value & 0x7f];
    while ((value >>= 7)) bytes.unshift((value & 0x7f) | 0x80);
    return bytes;
  }
  function conductorMidi(tempos, meters) {
    const events = [];
    for (const { tick, bpm } of tempos) {
      const micros = Math.round(60e6 / bpm);
      events.push({ tick, bytes: [0xff, 0x51, 3, micros >> 16, (micros >> 8) & 255, micros & 255] });
    }
    for (const { tick, num, den } of meters) events.push({ tick, bytes: [0xff, 0x58, 4, num, Math.log2(den), 24, 8] });
    events.sort((a, b) => a.tick - b.tick);
    const track = [];
    let previous = 0;
    for (const e of events) { const tick = Math.round(e.tick); track.push(...vlq(tick - previous), ...e.bytes); previous = tick; }
    track.push(0, 0xff, 0x2f, 0);
    const data = new Uint8Array(22 + track.length);
    data.set([77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, PPQ >> 8, PPQ & 255, 77, 84, 114, 107]);
    new DataView(data.buffer).setUint32(18, track.length);
    data.set(track, 22);
    return data;
  }

  /**
   * The session's whole conductor, as LUNA must be given it: what is already there before the
   * start bar, then the pattern's tempos and metres from the start bar on. In generator ticks.
   */
  function planConductor(session, pattern, bar) {
    const { tempoMap, timeSignatures, timeline } = session.musical;
    const scale = lunaPerGen();
    const startLuna = timeline.tickAtBar(bar);
    const startGen = Math.round(startLuna / scale);
    const tempos = tempoMap.items
      .filter((row) => row.tick.value < startLuna)
      .map((row) => ({ tick: Math.round(row.tick.value / scale), bpm: row.tempo.value }));
    const meters = timeSignatures.items
      .filter((row) => row.bar.value < bar)
      .map((row) => ({ tick: Math.round(row.tick.value / scale), num: row.numerator.value, den: row.denominator.value }));
    if (!tempos.length) tempos.push({ tick: 0, bpm: pattern.tempos[0].bpm });
    if (!meters.length && bar > 1) meters.push({ tick: 0, num: 4, den: 4 });
    for (const t of pattern.tempos) tempos.push({ tick: startGen + t.tick, bpm: t.bpm });
    let last = '';
    for (const b of pattern.bars) {
      const sig = `${b.num}/${b.den}`;
      if (sig !== last) meters.push({ tick: startGen + b.tick, num: b.num, den: b.den });
      last = sig;
    }
    // After the pattern, back to the tempo and metre that were there before it.
    const endGen = startGen + pattern.length;
    let tempoBefore = pattern.tempos[0].bpm;
    try { tempoBefore = timeline.tempoAt(startLuna) || tempoBefore; } catch { /* the pattern's own */ }
    if (Math.abs(tempoBefore - pattern.tempos.at(-1).bpm) > 0.01) tempos.push({ tick: endGen, bpm: tempoBefore });
    const sigBefore = sigAt(session, bar + pattern.bars.length);
    if (`${sigBefore.num}/${sigBefore.den}` !== last) meters.push({ tick: endGen, num: sigBefore.num, den: sigBefore.den });
    return { tempos, meters, startLuna };
  }

  async function writeConductor(luna, session, plan) {
    const bytes = conductorMidi(plan.tempos, plan.meters);
    const payload = {
      type: 'midi', session_package_uid: session.sessionPackageUid.value,
      import_id: Math.floor(Math.random() * 2147483647), name: 'Useful Implements conductor.mid',
    };
    const send = (phase, more) => luna.raw.post('/workspace/import_file', { ...payload, phase, ...more });
    const { uid } = await send('begin');
    try {
      for (let at = 0; at < bytes.length; at += 16384) {
        const part = bytes.subarray(at, at + 16384);
        await send('transfer', { uid, file_data: btoa(String.fromCharCode(...part)) });
      }
      await send('end', { uid });
    } catch (error) {
      await send('cancel', { uid }).catch(() => {});
      throw error;
    }
    await luna.raw.post(`${session.path}/import_tempo_map`, { uid: session.uid, file_uid: uid });
    const { tempoMap, timeSignatures } = session.musical;
    await Promise.all([tempoMap.reload?.(), timeSignatures.reload?.()]);
  }

  async function waitFor(test, ms = 8000, what = 'LUNA') {
    const until = Date.now() + ms;
    for (;;) {
      const value = test();
      if (value) return value;
      if (Date.now() > until) throw new Error(`${what} did not answer in time.`);
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  const sigAt = (session, bar) => {
    const rows = session.musical.timeSignatures.items.filter((r) => r.bar.value <= bar).sort((x, y) => x.bar.value - y.bar.value);
    const r = rows.at(-1);
    return r ? { num: r.numerator.value, den: r.denominator.value } : { num: 4, den: 4 };
  };

  /**
   * Make LUNA's metre follow the pattern bar by bar from `bar`, with LUNA's own time signature
   * command, then put back after the pattern whatever metre was there before. Returns how many
   * changes were written.
   */
  async function writeMetres(luna, session, pattern, bar) {
    const { musical } = session;
    const after = bar + pattern.bars.length;
    const before = sigAt(session, after);
    let last = '', count = 0;
    for (const [i, b] of pattern.bars.entries()) {
      const sig = `${b.num}/${b.den}`;
      if (sig === last) continue;
      last = sig;
      const there = sigAt(session, bar + i);
      if (`${there.num}/${there.den}` !== sig || !musical.timeSignatures.items.some((r) => r.bar.value === bar + i)) {
        await musical.setTimeSignature(b.num, b.den, bar + i);
        count++;
      }
    }
    if (`${before.num}/${before.den}` !== last) { await musical.setTimeSignature(before.num, before.den, after); count++; }
    await luna.settled?.();
    await musical.timeSignatures.reload?.();
    return count;
  }

  /** Does LUNA's ruler now show the pattern's metres from `bar`? */
  function metresMatch(session, pattern, bar) {
    return pattern.bars.every((b, i) => { const s = sigAt(session, bar + i); return s.num === b.num && s.den === b.den; });
  }

  /**
   * The installed plugins LUNA offers for an instrument slot (`'instrument'`) or an insert
   * (`'effect'`), one row per plugin name, sorted by name: `[{ pluginId, name, manufacturer }]`.
   */
  async function pluginChoices(luna, kind) {
    const rows = await luna.plugins.query({ insertType: kind === 'instrument' ? 'instrument' : 'effect_0' });
    const seen = new Set();
    return [...rows].filter((r) => { const k = `${r.manufacturer}|${r.name}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  /**
   * Load the chosen plugins onto a new track: `{ instrument, effects: [id, id] }`. Returns the
   * problems as text, rather than stopping the send over one plugin.
   */
  async function loadPlugins(luna, track, choice, who) {
    const problems = [];
    if (!choice) return problems;
    await track.effects?.load?.();
    const jobs = [['instrument', choice.instrument], ...(choice.effects ?? []).map((id, i) => [`effect_${i}`, id])].filter(([, id]) => id);
    for (const [slotId, pluginId] of jobs) {
      try {
        const slot = await waitFor(() => track.effects?.byId?.(slotId), 8000, `${who}'s ${slotId === 'instrument' ? 'instrument slot' : 'insert slot'}`);
        await slot.setPlugin(pluginId, { timeoutMs: 20000 });
      } catch (error) {
        const name = luna.plugins?.byId?.(pluginId)?.name?.value ?? pluginId;
        problems.push(`${who}: ${name} did not load (${error.code || error.message || error})`);
      }
    }
    return problems;
  }

  /**
   * Put a pattern into the session from `bar` (default: the playhead's bar): the metre changes
   * and the tempo changes (if `conductor`), then a new instrument track with one MIDI clip for
   * each part in `parts`. Returns the new tracks, and what went wrong with the rulers, if anything.
   */
  async function send(luna, session, pattern, { bar, parts = ['drums', 'bass', 'guitar'], conductor = true, plugins = {}, octaves = {}, onStep } = {}) {
    await session.musical.ready?.();
    const startBarNumber = Math.max(1, Math.round(bar ?? startBar(session)));
    const plan = planConductor(session, pattern, startBarNumber);
    let conductorError;
    if (conductor) {
      onStep?.('Writing the tempo and metre changes…');
      // The tempo map first: it carries the tempo changes (and the metres, if LUNA takes them).
      // Then LUNA's own time signature command, bar by bar, so the metres land either way.
      const problems = [];
      try { await writeConductor(luna, session, plan); } catch (error) { problems.push(`tempo map: ${error.message || error}`); }
      try { await writeMetres(luna, session, pattern, startBarNumber); } catch (error) { problems.push(`metre: ${error.message || error}`); }
      if (!metresMatch(session, pattern, startBarNumber)) problems.push('the ruler does not show the new metres');
      if (problems.length) conductorError = problems.join('; ');
    }
    // Where the bar starts now that the metres before it are settled.
    const startLuna = session.musical.timeline.tickAtBar(startBarNumber);
    const scale = lunaPerGen();
    const made = [];
    const pluginErrors = [];
    for (const part of PARTS.filter((p) => parts.includes(p.key))) {
      const notes = pattern.parts[part.key];
      if (!notes.length) continue;
      onStep?.(`Writing ${part.name} (${part.role})…`);
      const [track] = await session.newTrack({ name: part.name, trackType: 'instrument', stemFormat: 'stereo', makeNameUnique: true });
      await session.playlists?.load?.();
      const lane = await waitFor(() => session.playlistFor(track), 8000, `${part.name}'s track`);
      await lane.createNotes(notes.map((n) => ({
        pitch: Math.max(0, Math.min(127, n.pitch + (Number.isFinite(octaves[part.key]) ? octaves[part.key] * 12 : part.shift))),
        startTick: startLuna + Math.round(n.start * scale),
        stopTick: startLuna + Math.round((n.start + n.length) * scale),
        velocity: n.velocity,
      })));
      made.push(track);
      if (plugins[part.key]?.instrument || plugins[part.key]?.effects?.some(Boolean)) {
        onStep?.(`Loading ${part.name}'s plugins…`);
        pluginErrors.push(...await loadPlugins(luna, track, plugins[part.key], part.name));
      }
    }
    return { bar: startBarNumber, tracks: made, conductorError, pluginErrors };
  }

  globalThis.UsefulImplementsLuna = { ADD_ON_ID, PARTS, startBar, conductorMidi, planConductor, writeMetres, metresMatch, pluginChoices, loadPlugins, send };
})();
