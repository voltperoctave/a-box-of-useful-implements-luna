// The Box of Useful Implements: the window.
(() => {
  const U = globalThis.UsefulImplements;
  const L = globalThis.UsefulImplementsLuna;
  const S = globalThis.UsefulImplementsSynth;
  const V = globalThis.USEFUL_IMPLEMENTS ?? { version: '?', stage: '' };
  const $ = (id) => document.getElementById(id);
  $('ver').textContent = `${V.version}${V.stage ? ` ${V.stage}` : ''}`;
  const status = (text, error = false) => { $('status').textContent = text; $('status').classList.toggle('error', error); };

  // ---------- settings (remembered between uses) ----------
  const DEFAULTS = { section: 'verse', metre: 'auto', bars: 8, bpm: 100, modulation: 'none', complexity: 0.5, seed: 1 };
  let opts = { ...DEFAULTS };
  try { opts = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('useful-implements.options') ?? '{}') }; } catch { /* defaults */ }
  const remember = () => { try { localStorage.setItem('useful-implements.options', JSON.stringify(opts)); } catch { /* fine */ } };

  function segmented(id, entries, key, cast = (v) => v) {
    const box = $(id);
    box.replaceChildren(...entries.map(([value, label]) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.value = value;
      b.onclick = () => { opts[key] = cast(value); update(); };
      return b;
    }));
  }
  segmented('section', Object.entries(U.SECTIONS).map(([k, s]) => [k, s.label]), 'section');
  segmented('bars', [[4, '4'], [8, '8'], [16, '16']], 'bars', Number);
  $('metre').replaceChildren(new Option('Surprise me', 'auto'), ...Object.entries(U.METRES).map(([k, m]) => new Option(m.label, k)));
  $('modulation').replaceChildren(new Option('None', 'none'), new Option('Surprise me', 'auto'), ...Object.entries(U.MODULATIONS).map(([k, m]) => new Option(m.label, k)));
  $('metre').onchange = () => { opts.metre = $('metre').value; update(); };
  $('modulation').onchange = () => { opts.modulation = $('modulation').value; update(); };
  $('bpm').onchange = () => { opts.bpm = Math.max(40, Math.min(240, Number($('bpm').value) || 100)); update(); };
  $('complexity').oninput = () => { opts.complexity = Number($('complexity').value) / 100; update(); };
  $('seed').onchange = () => { opts.seed = Math.max(1, Math.round(Number($('seed').value) || 1)); update(); };
  $('dice').onclick = () => { opts.seed = 1 + Math.floor(Math.random() * 999998); update(); };

  // ---------- the pattern ----------
  let pattern;
  function update() {
    remember();
    pattern = U.generate(opts);
    for (const b of $('section').children) b.classList.toggle('on', b.dataset.value === opts.section);
    for (const b of $('bars').children) b.classList.toggle('on', Number(b.dataset.value) === opts.bars);
    $('metre').value = opts.metre; $('modulation').value = opts.modulation;
    $('bpm').value = opts.bpm; $('complexity').value = Math.round(opts.complexity * 100); $('seed').value = opts.seed;
    const secs = S.secondsAt(pattern, pattern.length);
    $('summary').innerHTML = '';
    const tempo = document.createElement('span'); tempo.className = 'tempo';
    tempo.textContent = pattern.tempos.map((t) => `${Math.round(t.bpm * 10) / 10} BPM`).join('  →  ');
    $('summary').append(`${pattern.summary}. ${pattern.bars.length} bars, ${secs.toFixed(1)} s. `, tempo);
    draw();
    if (S.isPlaying()) play();
  }

  // ---------- drawing ----------
  const COLOURS = { drums: '#d86a4a', bass: '#6fa3c9', guitar: '#9fc46a' };
  const D = U.DRUM;
  const DRUM_ROWS = [D.crash, D.china, D.ride, D.rideBell, D.hatOpen, D.hatClosed, D.tomHigh, D.tomMid, D.tomLow, D.tomFloor, D.snare, D.rim, D.kick];
  function draw() {
    const ruler = $('ruler');
    ruler.replaceChildren();
    let lastSig = '';
    pattern.bars.forEach((b, i) => {
      const x = (b.tick / pattern.length) * 100;
      const s = document.createElement('span');
      const sig = `${b.num}/${b.den}`;
      s.textContent = sig !== lastSig ? `${i + 1}  ${sig}` : `${i + 1}`;
      lastSig = sig;
      s.style.left = `${x}%`;
      ruler.append(s);
    });
    for (const t of pattern.tempos.slice(1)) {
      const s = document.createElement('span'); s.className = 'mod';
      s.textContent = `↳ ${t.label}`; s.style.left = `${(t.tick / pattern.length) * 100}%`;
      ruler.append(s);
    }
    for (const part of ['drums', 'bass', 'guitar']) {
      const canvas = $(`lane-${part}`);
      const w = canvas.clientWidth || 700, h = canvas.clientHeight || 92, dpr = devicePixelRatio || 1;
      canvas.width = w * dpr; canvas.height = h * dpr;
      const g = canvas.getContext('2d');
      g.scale(dpr, dpr);
      g.clearRect(0, 0, w, h);
      // bar and group lines
      for (const b of pattern.bars) {
        let t = b.tick;
        b.groups.forEach((n, gi) => {
          const x = Math.round((t / pattern.length) * w) + 0.5;
          g.strokeStyle = gi === 0 ? '#4a443d' : '#26221e';
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
          t += n * 480;
        });
      }
      const notes = pattern.parts[part];
      let rowOf, rows;
      if (part === 'drums') { rows = DRUM_ROWS.length; rowOf = (p) => Math.max(0, DRUM_ROWS.indexOf(p)); }
      else {
        const ps = notes.map((n) => n.pitch);
        const lo = Math.min(...ps, 200), hi = Math.max(...ps, 0);
        rows = Math.max(12, hi - lo + 1);
        rowOf = (p) => hi - p;
      }
      const rh = (h - 6) / rows;
      g.fillStyle = COLOURS[part];
      for (const n of notes) {
        g.globalAlpha = 0.35 + (n.velocity / 127) * 0.65;
        const x = (n.start / pattern.length) * w;
        const len = Math.max(2, (n.length / pattern.length) * w - 1);
        g.fillRect(x, 3 + rowOf(n.pitch) * rh, part === 'drums' ? Math.min(len, 5) : len, Math.max(2, rh - 1));
      }
      g.globalAlpha = 1;
    }
  }
  addEventListener('resize', () => pattern && draw());

  // ---------- octaves for Justine and Eve ----------
  // The octave each part is sent at, relative to where the generator writes it: Justine
  // defaults to one up (as before), Eve to none. The preview follows the change.
  const OCT_DEFAULT = { bass: 1, guitar: 0 };
  let octaves = { ...OCT_DEFAULT };
  try { octaves = { ...OCT_DEFAULT, ...JSON.parse(localStorage.getItem('useful-implements.octaves') ?? '{}') }; } catch { /* defaults */ }
  const showOct = (k) => { const v = octaves[k]; $(`oct-${k}`).textContent = v > 0 ? `+${v}` : String(v); };
  const previewTranspose = () => ({ bass: (octaves.bass - OCT_DEFAULT.bass) * 12, guitar: (octaves.guitar - OCT_DEFAULT.guitar) * 12 });
  for (const b of document.querySelectorAll('button[data-oct]')) b.onclick = () => {
    const k = b.dataset.oct;
    octaves[k] = Math.max(-2, Math.min(3, octaves[k] + Number(b.dataset.step)));
    showOct(k);
    try { localStorage.setItem('useful-implements.octaves', JSON.stringify(octaves)); } catch { /* fine */ }
    if (S.isPlaying()) play();
  };
  showOct('bass'); showOct('guitar');

  // ---------- preview ----------
  const partsChosen = () => [...document.querySelectorAll('input[data-part]')].filter((c) => c.checked).map((c) => c.dataset.part);
  function play() {
    S.play(pattern, { parts: partsChosen(), loop: $('loop').checked, transpose: previewTranspose() });
    $('play').textContent = '■ Stop';
    $('playhead').hidden = false;
    tick();
  }
  function stopPlay() { S.stop(); $('play').textContent = '▶ Preview'; $('playhead').hidden = true; }
  $('play').onclick = () => (S.isPlaying() ? stopPlay() : play());
  S.onEnded(() => { if (!S.isPlaying()) stopPlay(); });
  for (const c of document.querySelectorAll('input[data-part]')) c.onchange = () => { if (S.isPlaying()) play(); $('send').disabled = !session || !partsChosen().length; };
  function tick() {
    const p = S.position();
    if (p === undefined) return;
    const lane = $('lane-drums');
    $('playhead').style.transform = `translateX(${p * lane.clientWidth}px)`;
    requestAnimationFrame(tick);
  }
  addEventListener('keydown', (e) => {
    if (!$('splash').hidden) { hideSplash(); return; }
    if (e.target.closest?.('input, select')) return;
    if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); $('play').click(); }
  });

  // ---------- splash ----------
  const SPLASH_MS = 6500; // how long the splash stays up if nobody clicks it
  let splashDecided = false;
  function hideSplash() {
    const el = $('splash');
    if (el.hidden || el.classList.contains('out')) return;
    if (el.classList.contains('pending')) { splashDecided = true; el.classList.add('quick'); } // dismissed before it showed
    el.classList.add('out');
    setTimeout(() => { el.hidden = true; el.classList.remove('quick'); }, el.classList.contains('quick') ? 200 : 500);
  }
  $('splash-version').textContent = `Version ${V.version}${V.stage ? ` ${V.stage}` : ''}`;
  $('splash').onclick = hideSplash;
  // Once per session (or after 8 hours), not every time the window opens. LUNA closes the page
  // with the window, so this is remembered in local storage.
  function maybeSplash(sessionId) {
    if (splashDecided) return;
    splashDecided = true;
    let last;
    try { last = JSON.parse(localStorage.getItem('useful-implements.splash') ?? 'null'); } catch { last = null; }
    const fresh = !last || last.session !== sessionId || Date.now() - last.at > 8 * 3600e3;
    try { localStorage.setItem('useful-implements.splash', JSON.stringify({ session: sessionId, at: fresh ? Date.now() : last.at })); } catch { /* fine */ }
    const el = $('splash');
    if (!fresh) { el.classList.add('quick'); hideSplash(); return; }
    const show = () => { el.classList.remove('pending', 'out'); el.hidden = false; setTimeout(hideSplash, SPLASH_MS); };
    const img = el.querySelector('img');
    if (img.complete) show(); else { img.onload = show; img.onerror = () => hideSplash(); }
  }
  setTimeout(() => maybeSplash('none'), 1500); // no session to go by: decide anyway
  $('logo').onclick = () => { const el = $('splash'); el.classList.remove('out', 'quick', 'pending'); el.hidden = false; setTimeout(hideSplash, SPLASH_MS); };

  // ---------- LUNA ----------
  let luna, session;

  // Plugins for each part's new track: an instrument and two inserts, remembered by plugin id.
  let pluginPicks = {};
  try { pluginPicks = JSON.parse(localStorage.getItem('useful-implements.plugins') ?? '{}'); } catch { /* none */ }
  const pluginSelects = () => [...document.querySelectorAll('select[data-plugin]')];
  function pickFor(key) {
    const p = pluginPicks[key] ?? {};
    return { instrument: p.instrument || undefined, effects: [p.effects?.[0] || undefined, p.effects?.[1] || undefined] };
  }
  function showPlugins(instruments, effects) {
    for (const sel of pluginSelects()) {
      const key = sel.dataset.plugin, slot = sel.dataset.slot, isInst = slot === 'instrument';
      const list = isInst ? instruments : effects;
      const want = isInst ? pickFor(key).instrument : pickFor(key).effects[Number(slot)];
      sel.replaceChildren(new Option(isInst ? 'No instrument' : 'None', ''), ...list.map((r) => new Option(r.manufacturer ? `${r.name} (${r.manufacturer})` : r.name, r.pluginId)));
      // A plugin that is no longer installed stays chosen, marked, so the choice is not lost.
      if (want && !list.some((r) => r.pluginId === want)) sel.append(new Option(`${want} (not found)`, want));
      sel.value = want ?? '';
      sel.onchange = () => {
        const p = pluginPicks[key] ?? (pluginPicks[key] = { instrument: '', effects: ['', ''] });
        if (isInst) p.instrument = sel.value; else { p.effects = p.effects ?? ['', '']; p.effects[Number(slot)] = sel.value; }
        try { localStorage.setItem('useful-implements.plugins', JSON.stringify(pluginPicks)); } catch { /* fine */ }
      };
    }
  }
  for (const sel of pluginSelects()) { sel.replaceChildren(new Option('Connect to LUNA…', '')); sel.disabled = true; }
  async function loadPluginLists() {
    try {
      await luna.plugins?.ready?.().catch?.(() => undefined);
      const [instruments, effects] = await Promise.all([L.pluginChoices(luna, 'instrument'), L.pluginChoices(luna, 'effect')]);
      showPlugins(instruments, effects);
      for (const sel of pluginSelects()) sel.disabled = false;
    } catch (error) {
      for (const sel of pluginSelects()) sel.replaceChildren(new Option('Plugin list unavailable', ''));
    }
  }

  // The start bar: follows LUNA's playhead until a bar is typed; "playhead" goes back to following.
  let followPlayhead = true;
  const chosenBar = () => Math.max(1, Math.round(Number($('atbar').value) || 1));
  $('atbar').oninput = () => { followPlayhead = false; $('follow').classList.remove('on'); refreshSend(); };
  $('follow').onclick = () => { followPlayhead = true; $('follow').classList.add('on'); trackPlayhead(); };
  $('follow').classList.add('on');
  function trackPlayhead() {
    if (!followPlayhead || !session) return;
    try { const bar = L.startBar(session); if (document.activeElement !== $('atbar')) $('atbar').value = bar; } catch { /* keep */ }
    refreshSend();
  }
  function sendLabel() { return session ? `Send to LUNA at bar ${chosenBar()}` : 'Send to LUNA'; }
  let labelTimer;
  const refreshSend = () => { $('send').textContent = sendLabel(); $('send').disabled = !session || !partsChosen().length; };
  $('send').onclick = async () => {
    if (!session) return;
    const parts = partsChosen();
    $('send').disabled = true;
    try {
      const result = await L.send(luna, session, pattern, { bar: chosenBar(), parts, octaves: { bass: octaves.bass, guitar: octaves.guitar }, plugins: Object.fromEntries(['drums', 'bass', 'guitar'].map((k) => [k, pickFor(k)])), conductor: $('conductor').checked, onStep: (s) => status(s) });
      const names = result.tracks.map((t) => t.name.value).join(', ');
      if (result.conductorError) status(`Wrote ${names} at bar ${result.bar}, but the rulers did not take every change (${result.conductorError}). The metres from that bar should be: ${pattern.bars.map((x) => `${x.num}/${x.den}`).join(' ')}.`, true);
      else if (result.pluginErrors?.length) status(`Wrote ${names} at bar ${result.bar}, but: ${result.pluginErrors.join('; ')}.`, true);
      else {
        const bare = parts.filter((k) => !pickFor(k).instrument).length;
        status(`Done: ${names} at bar ${result.bar}${$('conductor').checked ? ', with the tempo and metre changes' : ''}.${bare ? ' Put an instrument on any track without one to hear it.' : ''}`);
      }
    } catch (error) {
      status(error.message || String(error), true);
    } finally { refreshSend(); }
  };

  async function connect() {
    for (let i = 0; i < 40 && !luna; i++) {
      try { luna = await Luna.connect(); } catch { await new Promise((r) => setTimeout(r, 3000)); }
    }
    if (!luna) return status('Not connected to LUNA: you can still generate and preview.', true);
    await luna.sessions.ready().catch(() => undefined);
    loadPluginLists();
    const bind = async () => {
      const current = luna.sessions.current();
      if (current === session) return;
      session = undefined; refreshSend();
      if (!current) { status('Open a session in LUNA to send patterns to it.'); return; }
      await current.ready().catch(() => undefined);
      await current.musical.ready?.().catch(() => undefined);
      session = current;
      maybeSplash(session.id ?? session.uid?.value ?? 'session');
      // Start from the session's tempo the first time.
      if (!localStorage.getItem('useful-implements.options')) {
        try { const bpm = session.musical.timeline.tempoAt(session.transport.tick); if (bpm) { opts.bpm = Math.round(bpm); update(); } } catch { /* keep 100 */ }
      }
      trackPlayhead();
      refreshSend();
      status('');
    };
    luna.sessions.focused.onChange(bind);
    luna.sessions.items.onChange(bind);
    await bind();
    clearInterval(labelTimer);
    labelTimer = setInterval(trackPlayhead, 500);
  }

  update();
  refreshSend();
  connect();
})();
