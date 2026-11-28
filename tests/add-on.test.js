import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const Luna = runInNewContext(read('../vendor/luna.global.js') + '\nLuna', {
  console, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, Blob, File, setTimeout, clearTimeout, queueMicrotask,
  atob, btoa, structuredClone, performance,
});
globalThis.Luna = Luna;
await import('../generator.js');
await import('../logic.js');
const U = globalThis.UsefulImplements;
const L = globalThis.UsefulImplementsLuna;

test('every section and metre makes notes inside the pattern, with sensible MIDI values', () => {
  for (const section of Object.keys(U.SECTIONS)) {
    for (const metre of ['auto', ...Object.keys(U.METRES)]) {
      for (const modulation of ['none', 'auto']) {
        const p = U.generate({ seed: 11, section, metre, bars: 8, bpm: 104, modulation, complexity: 0.7 });
        assert.equal(p.bars.length, 8);
        for (const [part, notes] of Object.entries(p.parts)) {
          assert.ok(notes.length > 0, `${section}/${metre}/${part} has notes`);
          for (const n of notes) {
            assert.ok(n.start >= 0 && n.start <= p.length, 'starts inside');
            assert.ok(n.length > 0 && n.pitch >= 0 && n.pitch < 128 && n.velocity >= 1 && n.velocity <= 127);
          }
        }
      }
    }
  }
});

test('bars add up, the riff starts on D, and the same seed gives the same pattern', () => {
  const p = U.generate({ seed: 5, section: 'chorus', metre: 'seven-five', bars: 4 });
  assert.deepEqual(p.bars.map((b) => `${b.num}/${b.den}`), ['7/8', '5/8', '7/8', '5/8']);
  for (const b of p.bars) assert.equal(b.groups.reduce((s, g) => s + g, 0) * 480, U.barTicks([b.num, b.den]));
  assert.equal(p.length, (7 + 5 + 7 + 5) * 480);
  assert.equal(p.parts.bass[0].pitch % 12, 2, 'D');
  assert.equal(JSON.stringify(U.generate({ seed: 5, section: 'chorus', metre: 'seven-five', bars: 4 })), JSON.stringify(p));
});

test('metric modulation changes tempo and metre halfway', () => {
  const p = U.generate({ seed: 3, section: 'verse', metre: 'seven', bars: 8, bpm: 120, modulation: 'dotted-quarter' });
  assert.equal(p.tempos.length, 2);
  assert.equal(p.tempos[1].bpm, 80); // dotted quarter becomes quarter: 120 * 2/3
  assert.equal(p.tempos[1].tick, p.bars[4].tick);
});

test('the conductor is a valid MIDI file with tempo and time signature events', () => {
  const bytes = L.conductorMidi([{ tick: 0, bpm: 120 }, { tick: 960 * 4, bpm: 80 }], [{ tick: 0, num: 7, den: 8 }]);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'MThd');
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint16(12), 960);
  assert.equal(String.fromCharCode(...bytes.slice(14, 18)), 'MTrk');
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  assert.ok(hex.includes('ff5103' + (500000).toString(16).padStart(6, '0')), '120 BPM');
  assert.ok(hex.includes('ff5804070318'), '7/8');
});

test('sends three named MIDI clips to new tracks at the start bar', async () => {
  const engine = new Luna.MockEngine();
  engine.addSession('s1', { name: 'Song', focused: true });
  const luna = await Luna.connect({ port_: engine.port() });
  try {
    await luna.sessions.ready();
    const session = luna.sessions.current();
    await session.ready();
    const p = U.generate({ seed: 9, section: 'chorus', metre: 'seven', bars: 4 });
    const result = await L.send(luna, session, p, { bar: 1, conductor: false });
    await luna.settled();
    assert.deepEqual(result.tracks.map((t) => t.name.value), ['Danielle', 'Justine', 'Eve']);
    const eve = session.playlistFor(result.tracks[2]);
    await eve.load?.();
    assert.ok(eve, 'Eve has a playlist');
    assert.deepEqual(L.PARTS.map((x) => x.shift), [0, 12, 0], 'Danielle on the GM drum map, Justine an octave up');
  } finally { luna.close?.(); }
});

test('writes the metres into LUNA from the chosen bar, and puts the old metre back after', async () => {
  const engine = new Luna.MockEngine();
  engine.addSession('s1', { name: 'Song', focused: true });
  const luna = await Luna.connect({ port_: engine.port() });
  try {
    await luna.sessions.ready();
    const session = luna.sessions.current();
    await session.ready();
    await session.musical.ready();
    const p = U.generate({ seed: 5, section: 'verse', metre: 'seven', bars: 8 });
    assert.equal(`${p.bars[0].num}/${p.bars[0].den}`, '7/8');
    const result = await L.send(luna, session, p, { bar: 5, parts: ['drums'], conductor: true });
    await luna.settled();
    assert.equal(result.bar, 5);
    assert.ok(L.metresMatch(session, p, 5), `metres from bar 5: ${result.conductorError ?? ''}`);
    const sig = (bar) => { const r = [...session.musical.timeSignatures.items].filter((x) => x.bar.value <= bar).sort((a, b) => a.bar.value - b.bar.value).at(-1); return r ? `${r.numerator.value}/${r.denominator.value}` : '4/4'; };
    assert.equal(sig(4), '4/4', 'before the pattern is untouched');
    assert.equal(sig(13), '4/4', 'after the pattern, back to the old metre');
    const lane = session.playlistFor(result.tracks[0]);
    assert.equal(lane.clips.items[0].start.value, session.musical.timeline.tickAtBar(5), 'the clip starts on bar 5');
  } finally { luna.close?.(); }
});

test('the octave switches move Justine and Eve', async () => {
  const engine = new Luna.MockEngine();
  engine.addSession('s1', { name: 'Song', focused: true });
  const luna = await Luna.connect({ port_: engine.port() });
  try {
    await luna.sessions.ready();
    const session = luna.sessions.current();
    await session.ready();
    const p = U.generate({ seed: 4, section: 'chorus', metre: 'nine', bars: 4 });
    const result = await L.send(luna, session, p, { bar: 1, parts: ['bass', 'guitar'], octaves: { bass: -1, guitar: 2 }, conductor: false });
    await luna.settled();
    const lowest = async (track) => { const clip = session.playlistFor(track).clips.items[0]; await clip.midi?.notes?.load?.(); return Math.min(...clip.midi.notes.items.map((n) => n.pitch)); };
    assert.equal(await lowest(result.tracks[0]), Math.min(...p.parts.bass.map((n) => n.pitch)) - 12, 'Justine an octave down');
    assert.equal(await lowest(result.tracks[1]), Math.min(...p.parts.guitar.map((n) => n.pitch)) + 24, 'Eve two octaves up');
  } finally { luna.close?.(); }
});
