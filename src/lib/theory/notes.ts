const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

export const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function pcName(pc: number, preferFlat = false): string {
  return (preferFlat ? FLAT : SHARP)[mod12(pc)];
}

/** Black keys within one octave, used by the note picker. */
export const IS_BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];
