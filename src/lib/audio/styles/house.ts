import type { StyleDef } from './types';

export const house: StyleDef = {
  name: 'House',
  tempo: 124,
  bassWave: 'sawtooth',
  patterns: {
    '4/4': {
      1: { pad: true, padVel: 0.35, cutoff: 700, sub: 'r...............', subLen: 8 },
      2: { pad: true, cutoff: 1500, pluck: '1.3.2.3.1.3.2.4.', hat: '..o.' },
      3: { pad: true, cutoff: 1900, kick: 'x...', hat: '..x.', sub: '..r.', subLen: 2, duck: 0.4 },
      4: { pad: true, cutoff: 1100, kick: 'x...', hat: 'x.x.', bass: 'r.r.', roll: true, duck: 0.4 },
      5: {
        pad: true, cutoff: 3500, kick: 'X...', clap: '....X...', hat: 'o.xo', ohat: '..x.',
        bass: '..r...r...r...ru', pluck: '1..2..3.1..2..3.', duck: 0.7,
      },
      6: {
        pad: true, cutoff: 6500, kick: 'X...', clap: '....X...', hat: 'o.xo', ohat: '..x.',
        bass: '..r.u.r...r.u.rf', pluck: '1..2..3.1..2..4.', stab: 'X..x..x...x..x..',
        duck: 0.85, crash: true,
      },
    },
    '6/8': {
      1: { pad: true, padVel: 0.35, cutoff: 700, sub: 'r...........', subLen: 6 },
      2: { pad: true, cutoff: 1500, pluck: '1.2.3.1.2.4.', hat: '..o.o.' },
      3: { pad: true, cutoff: 1900, kick: 'x.....', hat: '..x.x.', sub: 'r.....', subLen: 3, duck: 0.4 },
      4: { pad: true, cutoff: 1100, kick: 'x.....', hat: 'x.x.x.', bass: 'r.r.r.', roll: true, duck: 0.4 },
      5: {
        pad: true, cutoff: 3500, kick: 'X.....', clap: '......X.....', hat: 'o.x.x.', ohat: '....x.',
        bass: '..r.r.', pluck: '1.2.3.2.3.4.', duck: 0.7,
      },
      6: {
        pad: true, cutoff: 6500, kick: 'X.....', clap: '......X.....', hat: 'o.x.x.', ohat: '....x.',
        bass: '..r.u...r.uf', pluck: '1.2.3.2.3.4.', stab: 'X...x.x...x.', duck: 0.85, crash: true,
      },
    },
  },
};
