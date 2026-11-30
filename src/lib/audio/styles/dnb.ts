import type { StyleDef } from './types';

/** Two-step breakbeat with long reese-style bass notes. */
export const dnb: StyleDef = {
  name: 'Drum & bass',
  tempo: 174,
  bassWave: 'fatsawtooth',
  patterns: {
    '4/4': {
      1: { pad: true, padVel: 0.35, cutoff: 700 },
      2: { pad: true, cutoff: 1500, hat: '..o.', pluck: '1.....3.....2...' },
      3: {
        pad: true, cutoff: 1800, kick: 'x.........x.....', snare: '....o.......o...', hat: 'x.x.',
        sub: 'r...............', subLen: 8, duck: 0.3,
      },
      4: { pad: true, cutoff: 1100, kick: 'x...x...', hat: 'xoxo', bass: 'r.......', bassLen: 6, roll: true, duck: 0.3 },
      5: {
        pad: true, cutoff: 3500, kick: 'X.........X.....', snare: '....X..o.o..X...',
        hat: 'x.x.x.x.x.x.x.xo', bass: 'r.........r..u..', bassLen: 5, duck: 0.5,
      },
      6: {
        pad: true, cutoff: 6000, kick: 'X.........X..x..', snare: '....X..o.o..X..o',
        hat: 'xoxoxoxoxoxoxoxo', ohat: '......x.......x.', bass: 'r..r..u...r..r.f', bassLen: 3,
        stab: '......x.......x.', pluck: '1...3...2...5...', duck: 0.6, crash: true,
      },
    },
    '3/4': {
      5: {
        pad: true, cutoff: 3500, kick: 'X.....x.....', snare: '....X.....o.', hat: 'x.x.x.x.x.xo',
        bass: 'r.....r...u.', bassLen: 4, duck: 0.5,
      },
      6: {
        pad: true, cutoff: 6000, kick: 'X.....x..x..', snare: '....X.....Xo', hat: 'xoxoxoxoxoxo',
        ohat: '..x.....x...', bass: 'r..r..u..r.f', bassLen: 3, stab: '..x.....x...', duck: 0.6, crash: true,
      },
    },
    '6/8': {
      1: { pad: true, padVel: 0.35, cutoff: 700 },
      2: { pad: true, cutoff: 1500, hat: '..o.o.', pluck: '1.....3...2.' },
      3: {
        pad: true, cutoff: 1800, kick: 'x...........', snare: '......o.....', hat: 'x.x.x.',
        sub: 'r...........', subLen: 6, duck: 0.3,
      },
      4: { pad: true, cutoff: 1100, kick: 'x.....', hat: 'xoxoxo', bass: 'r.....', bassLen: 5, roll: true, duck: 0.3 },
      5: {
        pad: true, cutoff: 3500, kick: 'X.......x...', snare: '......X...o.', hat: 'x.x.x.x.x.xo',
        bass: 'r.......u...', bassLen: 5, duck: 0.5,
      },
      6: {
        pad: true, cutoff: 6000, kick: 'X...x...x...', snare: '......X...oo', hat: 'xoxoxoxoxoxo',
        ohat: '....x.....x.', bass: 'r..r..u..r.f', bassLen: 3, stab: '....x.....x.', duck: 0.6, crash: true,
      },
    },
  },
};
