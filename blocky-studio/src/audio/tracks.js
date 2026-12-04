// Pegtown audio — the seven original tunes, written as data for the generative player in music.js.
//
// Notation
//   chords : one bar per `|`; two chords in a bar split it in half; `%` repeats the previous bar.
//   mel    : one string per bar, tokens `Note/len` with len in 16th steps (default 2), `-` is a rest; 16 steps per bar.
//   patterns are 16-step strings:
//     bass  R root · 5 fifth · 8 octave · 3 third · 7 seventh · a approach to the next chord · `-` sustain · `.` rest
//     comp  x stab · X accent · o soft · r rolled chord
//     arp   digit = step on the chord ladder (0 root, 1 next chord tone up, …)
//     perc  k felt thump · s brush · h shaker · w/l woodblock hi/lo · c clave · t tick   (X accent · x normal · o ghost)
//   arrs   : alternative arrangements of a section; the form picks one per visit, later passes re-pick at random.
//     lead/dbl/answer: [instrument, transpose semitones, level]

const MAJOR = (root) => [0, 2, 4, 5, 7, 9, 11].map((x) => (x + root) % 12);

export const TRACK_DEFS = [
  // ───────────────────────────────────────────────────────────── hub ──────
  {
    id: 'hub', name: 'Toybox Town', bpm: 104, swing: 0.57, gain: 1.15,
    scale: MAJOR(0),
    inst: { comp: 'toyPiano', arp: 'kalimba', bass: 'bass' },
    patterns: {
      bass: { two: 'R-------5-----a-', bounce: 'R---..8.5---..a.', walk: 'R---3---5---a---' },
      comp: { offbeat: '....x.......x...', skank: '..x...x...x...x.', roll: 'r.........o.....', push: 'x.....x...x.....' },
      arp: { broken: '0.2.1.2.0.2.3.2.', up: '0.1.2.3.4.3.2.1.', sparse: '....2...3.....4.' },
      perc: {
        soft: { k: 'X.......x.......', h: '..x...x...x...x.' },
        groove: { k: 'X.....x.x.......', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.', w: '..........o...o.' },
        tinker: { w: 'x..x..x...x.x...', l: '....x.......x...', t: 'x.x.x.x.x.x.x.x.' },
      },
    },
    sections: {
      intro: {
        chords: 'C | Am7 | Fmaj7 | G',
        arrs: [{ arp: 'broken', bass: 'two', perc: 'soft', comp: 'roll', from: { bass: 2 }, fill: true }],
      },
      A: {
        chords: 'C | Am7 | Fmaj7 | G | C | Am7 | Dm7 G7 | C',
        mel: [
          'E5/2 G5/2 C6/4 A5/2 G5/2 E5/4',
          '-/2 E5/2 G5/2 A5/2 G5/4 E5/4',
          'F5/2 A5/2 C6/4 B5/2 A5/2 F5/4',
          '-/2 D5/2 G5/2 B5/2 A5/6 -/2',
          'E5/2 G5/2 C6/4 D6/2 C6/2 G5/4',
          '-/2 E5/2 A5/2 C6/2 B5/4 G5/4',
          'F5/2 A5/2 D6/4 B5/2 G5/2 F5/2 D5/2',
          'E5/3 D5/1 C5/8 -/4',
        ],
        arrs: [
          { lead: ['marimba', -12], bass: 'two', comp: 'offbeat', perc: 'soft' },
          { lead: ['marimba', 0], dbl: ['kalimba', -12, 0.6], var: 1, bass: 'bounce', comp: 'offbeat', arp: 'broken', perc: 'groove', fill: true },
          { lead: ['toyPiano', 0], var: 2, bass: 'bounce', comp: 'skank', arp: 'up', perc: 'groove', answer: ['glock', 0, 0.5] },
          { lead: ['marimba', 0], dbl: ['glock', 0, 0.38], var: 2, bass: 'walk', comp: 'offbeat', arp: 'broken', perc: 'groove', answer: ['glock', 0, 0.5], fill: true },
        ],
      },
      B: {
        chords: 'Am | Em7 | F | C/E | Dm7 | D7 | Gsus4 | G7',
        mel: [
          'A5/4 C6/2 E6/2 D6/4 C6/4',
          'B5/4 D6/2 G5/2 B5/6 -/2',
          'A5/4 C6/2 F5/2 A5/4 G5/2 F5/2',
          'G5/6 E5/2 C5/4 -/4',
          'F5/2 E5/2 F5/2 A5/2 D6/4 C6/4',
          'F#5/2 E5/2 F#5/2 A5/2 C6/4 D6/4',
          'C6/4 D6/2 G5/2 C6/4 D6/4',
          'B5/2 A5/2 G5/2 F5/2 D5/4 G5/4',
        ],
        arrs: [
          { lead: ['kalimba', -12], bass: 'two', comp: 'roll', perc: 'soft', arp: 'sparse', arpInst: 'musicBox' },
          { lead: ['musicBox', 0], dbl: ['marimba', -12, 0.7], var: 1, bass: 'walk', comp: 'push', perc: 'groove', arp: 'broken', fill: true },
        ],
      },
      C: {
        chords: 'F | C | F | C | Am | D7 | F | G',
        mel: [
          '-/4 A5/2 C6/2 A5/4 -/4',
          '-/4 G5/2 C6/2 G5/4 -/4',
          '-/4 A5/2 C6/2 F6/4 E6/2 C6/2',
          'G5/8 -/8',
          '-/4 A5/2 C6/2 E6/4 -/4',
          '-/4 A5/2 C6/2 F#6/4 -/4',
          'A5/2 C6/2 F6/2 A5/2 C6/2 F6/2 E6/2 C6/2',
          'D6/4 B5/4 G5/4 -/4',
        ],
        arrs: [
          { lead: ['toyPiano', 0], bass: 'bounce', perc: 'tinker', arp: 'up', answer: ['marimba', -12, 0.7] },
          { lead: ['kalimba', -12], dbl: ['musicBox', 0, 0.4], var: 1, bass: 'two', perc: 'tinker', comp: 'skank', answer: ['glock', 0, 0.5], fill: true },
        ],
      },
    },
    form: [['intro', 0], ['A', 0], ['A', 1], ['B', 0], ['A', 2], ['C', 0], ['B', 1], ['A', 3], ['C', 1]],
    loopFrom: 1,
  },

  // ──────────────────────────────────────────────────────────── obby ──────
  {
    id: 'obby', name: 'Hop Skip Clatter', bpm: 138, swing: 0.5, gain: 0.95,
    scale: MAJOR(7),
    inst: { comp: 'toyPiano', arp: 'kalimba', bass: 'bass' },
    bassStac: 0.7,
    patterns: {
      bass: { bounce: 'R.8.R.8.R.8.5.a.', hop: 'R..R..8.R..R..a.', tip: 'R.......5.....a.' },
      comp: { skank: '..x...x...x...x.', stabs: 'x..x..x.....x...', hits: 'X.......x.......' },
      arp: { zig: '0.2.1.3.2.4.3.2.', run: '0.1.2.3.4.3.2.1.' },
      perc: {
        hop: { k: 'X...x...X...x...', s: '....X.......X...', h: 'x.xxx.xxx.xxx.xx', w: '..x.....o.x.....' },
        skip: { k: 'X..x..x.X..x..x.', s: '....X.......X..o', h: 'x.x.x.x.x.x.x.x.', w: '......x.......x.' },
        tip: { w: 'x...x...x...x.x.', l: '..x...x...x.....', h: '....x.......x...' },
      },
    },
    sections: {
      intro: {
        chords: 'G | D',
        arrs: [{ perc: 'tip', bass: 'tip', comp: 'hits', from: { bass: 1, comp: 1 }, fill: true }],
      },
      A: {
        chords: 'G | G | C | D | G | Em | C D | G',
        mel: [
          'G5/2 B5/2 D6/2 B5/2 G5/2 -/2 D5/2 G5/2',
          'B5/3 A5/3 G5/2 -/2 B5/2 D6/4',
          'E6/2 C6/2 G5/2 C6/2 E6/2 -/2 C6/2 E6/2',
          'D6/3 E6/3 F#6/2 -/2 A5/2 D6/4',
          'G5/2 B5/2 D6/2 B5/2 G6/4 D6/2 B5/2',
          'E6/3 D6/3 B5/2 -/2 G5/2 B5/4',
          'C6/2 E6/2 G6/2 E6/2 D6/2 F#6/2 A6/2 F#6/2',
          'G6/3 D6/3 B5/2 G5/4 -/4',
        ],
        arrs: [
          { lead: ['marimba', 0], bass: 'bounce', comp: 'skank', perc: 'hop' },
          { lead: ['marimba', 0], dbl: ['glock', 0, 0.36], var: 1, bass: 'bounce', comp: 'skank', arp: 'zig', perc: 'hop', fill: true },
          { lead: ['toyPiano', 0], dbl: ['marimba', -12, 0.7], var: 2, bass: 'hop', comp: 'stabs', perc: 'skip', answer: ['glock', 0, 0.5], fill: true },
        ],
      },
      B: {
        chords: 'Em | C | G | D | Em | C | Am | D',
        mel: [
          'E5/2 G5/2 B5/4 A5/2 G5/2 E5/4',
          'E5/2 G5/2 C6/4 B5/2 G5/2 E5/4',
          'D5/2 G5/2 B5/2 D6/2 B5/4 G5/4',
          'A5/3 F#5/3 D5/2 -/2 D5/2 F#5/2 A5/2',
          'B5/2 E6/2 G6/4 F#6/2 E6/2 B5/4',
          'C6/2 E6/2 G6/4 E6/2 C6/2 G5/4',
          'A5/2 C6/2 E6/2 A6/2 G6/2 E6/2 C6/2 A5/2',
          'D6/2 -/2 D6/2 -/2 D6/1 E6/1 F#6/1 A6/1 D6/4',
        ],
        arrs: [
          { lead: ['toyPiano', 0], bass: 'hop', comp: 'stabs', perc: 'skip', arp: 'zig' },
          { lead: ['marimba', 0], dbl: ['kalimba', -12, 0.6], var: 1, bass: 'bounce', comp: 'skank', perc: 'hop', arp: 'run', fill: true },
        ],
      },
      C: {
        chords: 'C | G/B | Am | G | C | G/B | A7 | D',
        mel: [
          'E5/2 -/2 E5/2 G5/2 C6/4 -/4',
          'D5/2 -/2 D5/2 G5/2 B5/4 -/4',
          'C5/2 -/2 C5/2 E5/2 A5/4 -/4',
          'B5/2 A5/2 G5/2 D5/2 G5/4 -/4',
          'E5/2 -/2 E5/2 G5/2 C6/2 E6/2 G6/4',
          'D5/2 -/2 D5/2 G5/2 B5/2 D6/2 G6/4',
          'C#6/2 E6/2 G6/2 E6/2 C#6/2 A5/2 G5/2 E5/2',
          'F#5/2 A5/2 D6/2 F#6/2 A6/4 -/4',
        ],
        arrs: [
          { lead: ['kalimba', 0], bass: 'tip', perc: 'tip', comp: 'hits', answer: ['marimba', -12, 0.7] },
          { lead: ['kalimba', 0], dbl: ['musicBox', 0, 0.45], var: 1, bass: 'hop', perc: 'tip', arp: 'zig', answer: ['marimba', -12, 0.7], fill: true },
        ],
      },
    },
    form: [
      ['intro', 0], ['A', 0], ['A', 1], ['B', 0], ['A', 2], ['C', 0], ['B', 1],
      ['A', 1, 2], ['A', 2, 2], ['C', 1], ['B', 0], ['A', 1],
    ],
    loopFrom: 1,
  },

  // ─────────────────────────────────────────────────────────── chill ──────
  {
    id: 'chill', name: 'Felt Afternoon', bpm: 72, swing: 0.58, gain: 1.15,
    scale: MAJOR(5),
    inst: { comp: 'toyPiano', arp: 'kalimba', bass: 'bass' },
    bassStac: 0.95,
    delay: { beats: 0.75, fb: 0.3, mix: 0.22, parts: ['arp', 'lead'] },
    patterns: {
      bass: { long: 'R---------..5---', sway: 'R-------..5-..a-' },
      comp: { roll: 'r...............', two: 'r.........r.....' },
      arp: { slow: '0...2...1...3...', flow: '0.2.3.2.1.2.3.2.' },
      perc: {
        dust: { h: 'o...o...o...o...', c: '............o...' },
        felt: { k: 'X.........x.....', s: '........o.......', h: '..o...o...o...o.' },
      },
    },
    sections: {
      intro: {
        chords: 'Fmaj7 | C7sus4',
        arrs: [{ pad: true, bass: 'long', arp: 'twinkle', arpInst: 'musicBox' }],
      },
      A: {
        chords: 'Fmaj7 | Am7 | Bbmaj7 | C7sus4 | Fmaj7 | Dm7 | Gm7 | C7',
        mel: [
          'A5/6 C6/2 E6/4 -/4',
          '-/2 E6/2 D6/2 C6/2 A5/6 -/2',
          'D6/6 F6/2 A5/4 -/4',
          '-/2 G5/2 Bb5/2 C6/2 D6/8',
          'A5/6 C6/2 F6/4 E6/4',
          '-/2 D6/2 C6/2 A5/2 F5/6 -/2',
          'G5/4 Bb5/2 D6/2 F6/4 D6/4',
          'E6/6 D6/2 C6/8',
        ],
        arrs: [
          { lead: ['kalimba', -12], pad: true, bass: 'long', perc: 'dust' },
          { lead: ['kalimba', -12], dbl: ['musicBox', 0, 0.4], var: 1, pad: true, bass: 'sway', arp: 'slow', perc: 'felt' },
          { lead: ['toyPiano', -12], var: 2, pad: true, bass: 'sway', comp: 'roll', compInst: 'kalimba', perc: 'felt', answer: ['musicBox', 0, 0.55] },
        ],
      },
      B: {
        chords: 'Dm7 | % | Bbmaj7 | % | Gm7 | Am7 | Bbmaj7 | C7sus4',
        mel: [
          'F5/4 A5/4 D6/8',
          '-/4 C6/4 A5/8',
          'F5/4 A5/4 D6/6 C6/2',
          'A5/12 -/4',
          'G5/4 Bb5/4 D6/4 F6/4',
          'E6/6 C6/2 A5/8',
          'D6/4 F6/4 A6/6 G6/2',
          'F6/8 C6/8',
        ],
        arrs: [
          { lead: ['musicBox', 0], pad: true, bass: 'long', arp: 'slow', perc: 'dust' },
          { lead: ['marimba', -12], dbl: ['musicBox', 0, 0.4], var: 1, pad: true, bass: 'sway', comp: 'two', compInst: 'kalimba', perc: 'felt' },
        ],
      },
      C: {
        chords: 'Fmaj7 | Ebmaj7 | Bbmaj7 | C7sus4',
        arrs: [
          { pad: true, bass: 'long', arp: 'twinkle', arpInst: 'musicBox' },
          { pad: true, bass: 'long', arp: 'flow', perc: 'dust' },
        ],
      },
    },
    form: [['intro', 0], ['A', 0], ['A', 1], ['B', 0], ['C', 0], ['A', 2], ['B', 1], ['C', 1], ['A', 1]],
    loopFrom: 1,
  },

  // ──────────────────────────────────────────────────────────── race ──────
  {
    id: 'race', name: 'Marble Run', bpm: 156, swing: 0.5, gain: 1.0,
    scale: [2, 4, 5, 7, 9, 10, 0],
    inst: { comp: 'toyPiano', arp: 'kalimba', bass: 'bass' },
    bassStac: 0.75,
    patterns: {
      bass: { drive: 'R.R.R.R.R.R.R.a.', octave: 'R.8.R.8.R.8.R.a.', gallop: 'R.RRR.RRR.RRR.a.' },
      comp: { off: '..x...x...x...x.', stabs: 'x..x..x..x..x.x.', hits: 'X.....x.....x...' },
      arp: { eights: '0.2.1.2.3.2.1.2.', climb: '0.1.2.3.2.3.4.3.' },
      perc: {
        drive: { k: 'X...X...X...X...', s: '....X.......X...', h: 'xoxoxoxoxoxoxoxo', w: '..x...x...x..x..' },
        gallop: { k: 'X.....x.X.x.....', s: '....X.......X...', h: 'x.xxx.xxx.xxx.xx' },
        break: { k: 'X.......X.......', w: 'x.xx.xx.x.xx.xx.', c: '....x.......x...' },
      },
    },
    sections: {
      intro: {
        chords: 'Dm | Dm | Dm | C',
        arrs: [{ bass: 'drive', perc: 'break', comp: 'hits', arp: 'eights', from: { comp: 2, arp: 2 }, fill: true }],
      },
      A: {
        chords: 'Dm | Dm | F | C | Dm | Dm | Bb | C A7',
        mel: [
          'D5/2 F5/2 A5/2 D5/2 F5/2 A5/2 C6/2 A5/2',
          'D6/3 C6/3 A5/2 -/2 F5/2 A5/4',
          'C5/2 F5/2 A5/2 C5/2 F5/2 A5/2 C6/2 A5/2',
          'G5/3 E5/3 C5/2 -/2 E5/2 G5/4',
          'D5/2 F5/2 A5/2 D5/2 F5/2 A5/2 D6/2 F6/2',
          'E6/3 D6/3 A5/2 -/2 A5/2 D6/4',
          'D6/2 Bb5/2 F5/2 Bb5/2 D6/2 F6/2 D6/2 Bb5/2',
          'E6/2 C6/2 G5/2 C6/2 C#6/2 E6/2 A5/4',
        ],
        arrs: [
          { lead: ['marimba', -12], bass: 'drive', comp: 'off', perc: 'drive' },
          { lead: ['marimba', -12], dbl: ['toyPiano', 0, 0.5], bass: 'octave', comp: 'stabs', perc: 'gallop', fill: true },
          { lead: ['toyPiano', 0], dbl: ['marimba', -12, 0.75], var: 1, bass: 'gallop', comp: 'stabs', perc: 'drive', answer: ['glock', 0, 0.5], fill: true },
        ],
      },
      B: {
        chords: 'F | C | Dm | Bb | F | C | Bb | A7',
        mel: [
          'A5/6 C6/2 F6/8',
          'E6/6 D6/2 C6/4 G5/4',
          'F5/6 A5/2 D6/8',
          'D6/4 C6/2 Bb5/2 F5/4 Bb5/4',
          'A5/6 C6/2 F6/6 G6/2',
          'G6/4 E6/4 C6/4 E6/4',
          'D6/2 F6/2 Bb5/2 D6/2 F6/2 D6/2 Bb5/2 D6/2',
          'C#6/4 E6/4 A5/2 C#6/2 E6/2 A6/2',
        ],
        arrs: [
          { lead: ['toyPiano', 0], dbl: ['glock', 0, 0.4], bass: 'drive', comp: 'off', arp: 'eights', perc: 'gallop' },
          { lead: ['marimba', 0], dbl: ['kalimba', -12, 0.6], var: 1, bass: 'octave', comp: 'stabs', arp: 'climb', perc: 'drive', fill: true },
        ],
      },
      C: {
        chords: 'Dm | Dm | G | G | Dm | Dm | Bb C | Dm',
        mel: [
          'D4/2 D4/2 F4/2 D4/2 A4/2 D4/2 G4/2 F4/2',
          'D4/2 D4/2 F4/2 D4/2 C5/4 A4/4',
          'G4/2 G4/2 B4/2 G4/2 D5/2 G4/2 B4/2 D5/2',
          'G4/2 G4/2 B4/2 D5/2 F5/4 E5/4',
          'D5/2 D5/2 F5/2 D5/2 A5/2 D5/2 G5/2 F5/2',
          'D5/2 D5/2 F5/2 D5/2 C6/4 A5/4',
          'Bb4/2 D5/2 F5/2 Bb5/2 C5/2 E5/2 G5/2 C6/2',
          'D6/4 A5/4 D5/4 -/4',
        ],
        arrs: [
          { lead: ['marimba', 0], bass: 'drive', perc: 'break' },
          { lead: ['marimba', 0], dbl: ['kalimba', 12, 0.45], bass: 'octave', perc: 'break', comp: 'hits', answer: ['toyPiano', 0, 0.6], fill: true },
        ],
      },
    },
    form: [
      ['intro', 0], ['A', 0], ['A', 1], ['B', 0], ['A', 2], ['C', 0], ['C', 1], ['B', 1], ['A', 1], ['B', 0], ['A', 2],
    ],
    loopFrom: 1,
  },

  // ────────────────────────────────────────────────────────── spooky ──────
  {
    id: 'spooky', name: 'Attic After Dark', bpm: 100, swing: 0.6, gain: 1.03,
    scale: [9, 11, 0, 2, 4, 5, 8],
    inst: { comp: 'toyPiano', arp: 'musicBox', bass: 'marimba' },
    bassStac: 0.5, bassLow: 45, arpBase: 69,
    mix: { bass: 1.2 },
    patterns: {
      bass: { tiptoe: 'R...5...R...5...', creep: 'R.....R.5...3.a.' },
      comp: { off: '..x...x...x...x.', shiver: 'o.......x..x....' },
      arp: { mbox: '0.2.1.2.0.2.1.2.', web: '4.2.3.1.2.0.1.2.' },
      perc: {
        tiptoe: { w: 'x.......x.......', l: '....x.......x...', k: 'o...............' },
        creep: { k: 'X.......x.......', s: '....o.......o...', t: 'x.x.x.x.x.x.x.x.', w: '......x.......xx' },
        bones: { w: 'x.xx..x.x.xx..x.', l: '....x.......x...', k: 'X.......x.......' },
      },
    },
    sections: {
      intro: {
        chords: 'Am | Am | E7 | E7',
        arrs: [{ bass: 'tiptoe', perc: 'tiptoe', arp: 'mbox', comp: 'shiver', from: { arp: 2, comp: 1 } }],
      },
      A: {
        chords: 'Am | Am | Dm | E7 | Am | F7 | E7 | Am',
        mel: [
          'A4/2 -/2 C5/2 -/2 E5/2 D#5/2 E5/4',
          'A5/2 -/2 G#5/2 -/2 A5/2 E5/2 C5/4',
          'D5/2 -/2 F5/2 -/2 A5/2 G#5/2 A5/4',
          'B5/2 -/2 G#5/2 -/2 E5/2 F5/2 E5/4',
          'A4/2 -/2 C5/2 -/2 E5/2 D#5/2 E5/2 A5/2',
          'C6/2 -/2 A5/2 -/2 Eb5/4 F5/4',
          'E5/2 G#5/2 B5/2 D6/2 C6/2 B5/2 G#5/2 E5/2',
          'A5/4 -/2 E5/2 A4/4 -/4',
        ],
        arrs: [
          { lead: ['musicBox', 0], bass: 'tiptoe', perc: 'tiptoe' },
          { lead: ['musicBox', 0], dbl: ['marimba', -12, 0.6], var: 1, bass: 'tiptoe', comp: 'off', perc: 'creep' },
          { lead: ['toyPiano', 0], dbl: ['musicBox', 12, 0.4], var: 2, bass: 'creep', comp: 'off', perc: 'creep', fill: true },
        ],
      },
      B: {
        chords: 'F | % | Dm | % | Bb | % | E7 | %',
        mel: [
          'A5/8 C6/8',
          'F5/12 -/4',
          'A5/8 D6/8',
          'F5/12 -/4',
          'Bb5/8 D6/8',
          'F6/8 D6/4 Bb5/4',
          'B5/8 G#5/8',
          'E5/8 -/8',
        ],
        arrs: [
          { lead: ['ghost', -12], bass: 'tiptoe', arp: 'mbox', perc: 'tiptoe' },
          { lead: ['ghost', -12], dbl: ['musicBox', 0, 0.4], bass: 'creep', arp: 'web', comp: 'shiver', perc: 'creep', fill: true },
        ],
      },
      C: {
        chords: 'Am | E7 | Am | E7 | Dm | Am | Bb7 | E7',
        mel: [
          'E5/1 E5/1 A5/2 E5/2 C5/2 E5/2 A5/2 -/4',
          'E5/1 E5/1 G#5/2 E5/2 B4/2 E5/2 G#5/2 -/4',
          'A5/1 A5/1 C6/2 A5/2 E5/2 A5/2 C6/2 E6/4',
          'D6/2 B5/2 G#5/2 E5/2 D5/2 E5/2 G#5/4',
          'D5/1 D5/1 F5/2 D5/2 A4/2 D5/2 F5/2 A5/4',
          'C6/2 A5/2 E5/2 C5/2 A4/4 -/4',
          'Bb4/2 D5/2 F5/2 Ab5/2 Bb5/2 Ab5/2 F5/2 D5/2',
          'E5/2 G#5/2 B5/2 D6/2 E6/4 -/4',
        ],
        arrs: [
          { lead: ['marimba', 0], bass: 'tiptoe', perc: 'bones' },
          { lead: ['marimba', 0], dbl: ['toyPiano', 0, 0.5], bass: 'creep', perc: 'bones', comp: 'off', answer: ['musicBox', 12, 0.5], fill: true },
        ],
      },
    },
    form: [['intro', 0], ['A', 0], ['A', 1], ['B', 0], ['A', 2], ['C', 0], ['B', 1], ['A', 1], ['C', 1]],
    loopFrom: 1,
  },

  // ─────────────────────────────────────────────────────────── space ──────
  {
    id: 'space', name: 'Paper Moon Drift', bpm: 80, swing: 0.5, gain: 1.03,
    scale: [2, 4, 6, 8, 9, 11, 1],
    inst: { comp: 'kalimba', arp: 'kalimba', bass: 'bass' },
    bassStac: 0.95,
    delay: { beats: 0.75, fb: 0.42, mix: 0.34, parts: ['arp', 'lead', 'dbl'] },
    rev: { lead: 0.4, dbl: 0.45, arp: 0.4, pad: 0.4 },
    patterns: {
      bass: { long: 'R---------------', pulse: 'R-------..R-..5-' },
      comp: { roll: 'r...............' },
      arp: { float: '0.2.4.2.3.2.4.2.', rise: '0...1...2...4...' },
      perc: {
        pulse: { k: 'o...............', t: '....o.......o...' },
        drift: { k: 'o.........o.....', h: '..o...o...o...o.' },
      },
    },
    sections: {
      intro: {
        chords: 'Dmaj7 | %',
        arrs: [{ pad: true, bass: 'long', arp: 'twinkle', arpInst: 'musicBox' }],
      },
      A: {
        chords: 'Dmaj7 | % | E/D | % | Bm9 | % | Gmaj7 | Asus4',
        mel: [
          'F#5/8 A5/4 C#6/4',
          'E6/12 -/4',
          'G#5/8 B5/4 E6/4',
          'F#6/12 -/4',
          'D6/8 C#6/4 A5/4',
          'F#5/12 -/4',
          'B5/8 D6/4 F#6/4',
          'E6/8 D6/4 A5/4',
        ],
        arrs: [
          { lead: ['musicBox', 0], pad: true, bass: 'long', arp: 'float' },
          { lead: ['glock', 0, 0.9], dbl: ['kalimba', -12, 0.6], var: 1, pad: true, bass: 'pulse', arp: 'float', perc: 'pulse' },
          { lead: ['ghost', -12], dbl: ['glock', 0, 0.4], pad: true, bass: 'long', arp: 'twinkle', arpInst: 'musicBox', perc: 'drift' },
        ],
      },
      B: {
        chords: 'F#m7 | % | Dmaj7 | % | Bbmaj7 | % | Cmaj7#11 | A7sus4',
        mel: [
          'C#6/6 B5/2 A5/8',
          '-/4 E5/4 A5/4 C#6/4',
          'F#6/6 E6/2 D6/8',
          '-/4 A5/4 D6/4 F#6/4',
          'F6/6 D6/2 Bb5/8',
          '-/4 F5/4 A5/4 D6/4',
          'E6/6 F#6/2 G6/8',
          'E6/8 D6/4 A5/4',
        ],
        arrs: [
          { lead: ['kalimba', 0], pad: true, bass: 'pulse', arp: 'twinkle', arpInst: 'musicBox', perc: 'pulse' },
          { lead: ['musicBox', 0], dbl: ['ghost', -12, 0.45], var: 1, pad: true, bass: 'long', arp: 'rise', perc: 'drift' },
        ],
      },
      C: {
        chords: 'Dmaj7 | Gmaj7 | Dmaj7 | Asus4',
        arrs: [
          { pad: true, bass: 'long', arp: 'twinkle', arpInst: 'musicBox' },
          { pad: true, bass: 'pulse', arp: 'rise', perc: 'pulse' },
        ],
      },
    },
    form: [['intro', 0], ['A', 0], ['A', 1], ['B', 0], ['C', 0], ['A', 2], ['B', 1], ['C', 1], ['A', 1]],
    loopFrom: 1,
  },

  // ───────────────────────────────────────────────────────── victory ──────
  {
    id: 'victory', name: 'Ta-da!', bpm: 132, swing: 0.5, gain: 1.1, loop: false, tail: 2.6,
    scale: MAJOR(0),
    inst: { comp: 'toyPiano', arp: 'musicBox', bass: 'bass' },
    bassStac: 0.8, arpBase: 72,
    patterns: {
      bass: { fan: 'R...R.R.5...5.a.', hold: 'R-----------....' },
      comp: { hits: 'X...x.x.X...x.x.', final: 'r...............' },
      arp: { sparkle: '..0123456.5.6...' },
      perc: {
        fanfare: { k: 'X...x...X...x...', s: 'o.ooX.ooo.ooX.oo', h: 'x.x.x.x.x.x.x.x.' },
        final: { k: 'X...............', s: 'X...............', w: 'x...............' },
      },
    },
    sections: {
      V: {
        chords: 'C | F G | Ab Bb | C',
        mel: [
          'G4/2 C5/2 E5/2 G5/2 C6/3 G5/1 C6/4',
          'A5/2 C6/2 F6/4 B5/2 D6/2 G6/4',
          'C6/2 Eb6/2 Ab6/4 D6/2 F6/2 Bb6/4',
          'E6/2 G6/2 C7/12',
        ],
        arrs: [{ lead: ['marimba', -12], dbl: ['glock', 0, 0.45], bass: 'fan', comp: 'hits', perc: 'fanfare', fill: true }],
      },
      end: {
        chords: 'C',
        mel: ['C6/16'],
        arrs: [{ lead: ['marimba', -12], dbl: ['glock', 0, 0.5], bass: 'hold', comp: 'final', perc: 'final', arp: 'sparkle' }],
      },
    },
    form: [['V', 0], ['end', 0]],
  },
];
