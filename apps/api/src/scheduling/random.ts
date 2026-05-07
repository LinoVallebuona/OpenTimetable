export interface SeededRandom {
  next: () => number;
  nextInt: (max: number) => number;
  pick: <T>(values: T[]) => T;
}

export const createSeededRandom = (seed: number): SeededRandom => {
  let state = seed >>> 0;
  const next = () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    nextInt: (max: number) => Math.floor(next() * max),
    pick: <T>(values: T[]) => values[Math.floor(next() * values.length)]!,
  };
};

