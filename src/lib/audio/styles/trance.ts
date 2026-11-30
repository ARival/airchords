import type { StyleDef } from './types';

export const trance: StyleDef = {
  name: 'Trance',
  tempo: 138,
  bassWave: 'sawtooth',
  patterns: {
    '4/4': {
      1: { pad: true, padVel: 0.35, cutoff: 600, sub: 'r...............', subLen: 12 },
      2: { pad: true, cutoff: 1700, pluck: '1231423112314231', hat: 'o.o.' },
      3: { pad: true, cutoff: 1600, kick: 'x...', hat: '..x.', bass: '..r.', duck: 0.5 },
      4: { pad: true, cutoff: 1000, kick: 'x...', hat: 'oxox', bass: '.rrr', pluck: '1231', roll: true, duck: 0.5 },
      5: {
        pad: true, cutoff: 4000, kick: 'X...', clap: '....X...', hat: 'o.oo', ohat: '..x.',
        bass: '.rrr', pluck: '1231423112314231', duck: 0.8,
      },
      6: {
        pad: true, cutoff: 7500, kick: 'X...', clap: '....X...', hat: 'o.oo', ohat: '..X.',
        bass: '.rru.rrr', pluck: '1234532112345321', stab: 'X.....x...x.....', duck: 0.9, crash: true,
      },
    },
    '6/8': {
      1: { pad: true, padVel: 0.35, cutoff: 600, sub: 'r...........', subLen: 9 },
      2: { pad: true, cutoff: 1700, pluck: '123123', hat: 'o.o.o.' },
      3: { pad: true, cutoff: 1600, kick: 'x.....', hat: '..x.x.', bass: '..r.r.', duck: 0.5 },
      4: { pad: true, cutoff: 1000, kick: 'x.....', hat: 'oxoxox', bass: '.rrrrr', pluck: '123123', roll: true, duck: 0.5 },
      5: {
        pad: true, cutoff: 4000, kick: 'X.....', clap: '......X.....', hat: 'o.o.o.', ohat: '..x.x.',
        bass: '.rrrrr', pluck: '123432', duck: 0.8,
      },
      6: {
        pad: true, cutoff: 7500, kick: 'X.....', clap: '......X.....', hat: 'o.o.o.', ohat: '..x.X.',
        bass: '.rrurr', pluck: '123454321234', stab: 'X.....x...x.', duck: 0.9, crash: true,
      },
    },
  },
};
