import { type Band, bandsOf, evenly, type Layout } from './mesh';
import { chance, mix } from './numbers';
import { deepTone, lightTone, type Tone, TOP, WHEEL } from './palette';

interface Flight {
  count: number;
  steps: readonly number[];
  /** How far the film has run when the first and the last of them come in. */
  from: number;
  to: number;
  /** How far it has run when the ends of the first and the last do. */
  goes: readonly [number, number];
  /** How wide the thinnest and the widest are. */
  wide: readonly [number, number];
  /** How far beside the eye they pass. */
  aside: readonly [number, number];
  /** Whether they are cut from the satin. */
  satin: number;
  /** How strong the weakest and the strongest are. */
  strong: readonly [number, number];
  /** A colour of the wheel as their light has it. */
  lit: (tone: Tone) => Tone;
}

/** The threads that come out of the black first, and the wide beams, with their fibres. */
const FLIGHTS: readonly Flight[] = [
  {
    count: 18,
    steps: evenly(28),
    from: 0,
    to: 3,
    goes: [7, 9.4],
    wide: [0.012, 0.04],
    aside: [0.5, 1.7],
    satin: 0.7,
    strong: [0.75, 1],
    lit: lightTone,
  },
  {
    count: 30,
    steps: evenly(28),
    from: 1.6,
    to: 5.6,
    goes: [8.4, 10],
    wide: [0.04, 0.13],
    aside: [0.75, 1.6],
    satin: 1,
    strong: [0.2, 0.55],
    lit: deepTone,
  },
  {
    count: 48,
    steps: evenly(28),
    from: 1.6,
    to: 5.6,
    goes: [8.4, 10],
    wide: [0.006, 0.03],
    aside: [0.7, 1.7],
    satin: 0,
    strong: [0.25, 0.75],
    lit: lightTone,
  },
];

/** How far round the wide beams are, in sixths of a turn, for each to run into the arm of its own colour. */
const MEETS = 2.2;

/** Where the threads come in, in sixths of a turn: one after the other round the eye, from two sides. */
const facing = (i: number, count: number) => ((i % 2) * 3 + (Math.floor(i / 2) * 6) / count) % 6;

function needle(i: number, flight: Flight): Band {
  const { count, steps, from, to, goes, wide, aside, satin, strong, lit } = flight;
  const own = (n: number) => chance((i + count) * 7.31 + n);
  const near = (own(1) + own(9) + own(11)) / 1.5 - 1;
  const place = from === 0 ? facing(i, count) : i % 6;
  const turn = (MEETS - place + 0.55 * near) / 6;
  const born = mix(from, to, (i + own(2)) / count);
  const way = [turn * 2 * Math.PI, mix(...aside, own(3)), born, mix(...goes, own(4))];
  const kind = [mix(...wide, own(5) ** 1.8), satin, mix(...strong, own(7) ** 1.5)];
  const tone = lit(WHEEL[Math.round(place)] ?? TOP);
  return {
    steps,
    at: (step, side) => [step, side],
    own: [...way, ...kind, ...tone],
  };
}

/** The numbers of each point of `streaks`. */
export const STREAK: Layout = [
  ['aStrip', 2],
  ['aWay', 4],
  ['aKind', 3],
  ['aTone', 3],
];

/** The beams that fly from beside the eye into the dark. */
export const streaks = () =>
  bandsOf(
    STREAK,
    FLIGHTS.flatMap((flight) => Array.from({ length: flight.count }, (_, i) => needle(i, flight))),
  );
