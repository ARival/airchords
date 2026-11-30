import type { StyleDef } from './types';

/** Half-time drums; at high intensity the sustained pad gives way to rhythmic supersaw chords. */
export const futureBass: StyleDef = {
  name: 'Future bass',
  tempo: 150,
  bassWave: 'square',
  patterns: {
    '4/4': {
      1: { pad: true, padVel: 0.35, cutoff: 800 },
      2: { pad: true, cutoff: 1600, pluck: '1...3...2...4.5.' },
      3: {
        pad: true, cutoff: 2000, kick: 'x.........x.....', snare: '........x.......', hat: 'x.x.',
        sub: 'r...............', subLen: 8, duck: 0.4,
      },
      4: { pad: true, cutoff: 1200, kick: 'x...x...', hat: 'xoxo', sub: 'r...r...', subLen: 3, roll: true, duck: 0.4 },
      5: {
        pad: false, cutoff: 5000, kick: 'X.....x...X.....', snare: '........X.......',
        hat: 'x.x.x.xxx.x.xoxo', sub: 'r.....r...r.....', subLen: 4,
        stab: 'X..x..x.X..x..x.', duck: 0.6,
      },
      6: {
        pad: false, cutoff: 7000, kick: 'X.....x...X..x..', snare: '........X.......',
        hat: 'x.x.x.xxx.x.xoxo', ohat: '....x.......x...', sub: 'r.....r...r..r..', subLen: 4,
        bass: 'r.....r...u.....', bassLen: 3, pluck: '5.3.4.2.5.3.4.1.',
        stab: 'X..x..x.X.x.X.xx', duck: 0.75, crash: true,
      },
    },
    '6/8': {
      1: { pad: true, padVel: 0.35, cutoff: 800 },
      2: { pad: true, cutoff: 1600, pluck: '1...3.2...4.' },
      3: {
        pad: true, cutoff: 2000, kick: 'x...........', snare: '......x.....', hat: 'x.x.x.',
        sub: 'r...........', subLen: 6, duck: 0.4,
      },
      4: { pad: true, cutoff: 1200, kick: 'x.....', hat: 'xoxoxo', sub: 'r.....', subLen: 3, roll: true, duck: 0.4 },
      5: {
        pad: false, cutoff: 5000, kick: 'X.........x.', snare: '......X.....', hat: 'x.x.xxx.x.xo',
        sub: 'r.........r.', subLen: 4, stab: 'X...x.X...x.', duck: 0.6,
      },
      6: {
        pad: false, cutoff: 7000, kick: 'X...x.....x.', snare: '......X.....', hat: 'x.x.xxx.x.xo',
        ohat: '....x.....x.', sub: 'r...r.....r.', subLen: 3, bass: 'r.....u.....', bassLen: 3,
        pluck: '5.3.4.5.2.1.', stab: 'X.x.x.X.x.xx', duck: 0.75, crash: true,
      },
    },
  },
};
