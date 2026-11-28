# The Box of Useful Implements for LUNA

By EventField Audio. Odd-metre progressive metal patterns in D minor for drums, bass and guitar:
shifting time signatures, polymeter and metric modulation, written into LUNA as MIDI with the tempo
and metre changes. Beta.

The three parts are **Danielle** (drums), **Justine** (bass) and **Eve** (guitar).

## Use

1. Open **Add Ons > Windows > The Box of Useful Implements**.
2. Pick a section (Verse, Chorus, Build, Breakdown, Outro), a metre (or Surprise me), the number of bars,
   a tempo and, if you like, a metric modulation halfway through. Complexity makes it busier and stranger.
   **New pattern** rolls a new one with the same settings; the seed brings one back.
3. **Preview** plays it with built-in sounds (P).
4. Under **Plugins**, choose an instrument and up to two inserts for each part's track, if you like.
5. Choose the bar to start at: **at bar** follows LUNA's playhead until you type a number, and
   **playhead** goes back to following it.
6. Press **Send to LUNA**: three new instrument tracks, one MIDI clip each, from that bar. With
   *tempo & metre* ticked, LUNA's rulers change to the pattern's metres and tempos from that bar,
   and go back to what they were after it. Put an instrument on any track that has none.

Danielle uses the General MIDI drum map, which Superior Drummer 3's default map follows (kick 36, snare 38, hats 42/44/46, ride 51/53, crash 49, china 52, toms 48/45/43/41). Justine's bass is sent an octave above (from D2, note 38).

Patterns are made at random from a seed, out of the devices of the style (odd groupings, polymeter,
metric modulation, the flat second and the tritone), never copied from any recording.

## Development

```sh
npm install
npm test
npx ua-builder install
```

| File | What it is |
|---|---|
| `generator.js` | The pattern generator: no DOM, no LUNA. |
| `logic.js` | Writing a pattern into LUNA: tempo map, tracks, clips. |
| `synth.js` | The preview player. |
| `main.js`, `index.html` | The window. |

## Licence

Copyright (c) 2026 James Richmond (EventField Audio). All rights reserved: see `LICENSE`.
`vendor/luna.global.js` is the LUNA Builder SDK from Universal Audio, under the Apache License 2.0 (see
`vendor/LICENSE` and `vendor/NOTICE`). The fonts in `assets/fonts` are under the SIL Open Font License.
