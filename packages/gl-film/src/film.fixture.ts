import type { GlFilm } from './film';

/** Four seconds of two steps: one draws into a small picture, the other cuts what it reads there out of the screen. */
export const FILM: GlFilm = {
  seconds: 4,
  rest: { from: 2, to: 3, swing: 1 },
  rate: 1,
  stride: 3,
  moments: Float32Array.from([1, 0, 0, 1, 10, 0, 1, 20, 0, 1, 30, 4, 0, 40, 8]),
  hardest: 1,
  programs: [
    { vertex: 'sky-vs', fragment: 'sky-fs' },
    { vertex: 'door-vs', fragment: 'door-fs' },
  ],
  bodies: [
    {
      layout: [
        ['aAt', 2],
        ['aTone', 1],
      ],
      points: Float32Array.from([0, 0, 1, 1, 0, 1, 0, 1, 1]),
      index: Uint16Array.from([0, 1, 2]),
    },
  ],
  pictures: [
    { wide: 8, tall: 4 },
    { wide: 1, tall: 1, dots: Uint8Array.from([1, 2, 3, 4]), isEndless: true, isFarToo: true },
  ],
  steps: [
    {
      program: 0,
      body: 0,
      into: 0,
      isFirst: true,
      blend: 'add',
      reads: [['uGrain', 1]],
      numbers: [{ name: 'uSky', size: 1, count: 1, from: 1 }],
      power: 0,
    },
    {
      program: 1,
      body: 0,
      into: -1,
      isFirst: false,
      blend: 'cut',
      reads: [['uSmall', 0]],
      numbers: [{ name: 'uDoor', size: 2, count: 1, from: 1 }],
      power: 2,
    },
  ],
};
