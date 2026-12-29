import { COMES, OUTLINES } from './lettering';
import { type Band, bandsOf, type Layout } from './mesh';
import { chance, mix, within } from './numbers';
import { type Bow, bowAt, type Point, triosOf } from './outline';
import { deepLetterTone, type Letter, letterTone } from './palette';
import { NOTES } from './tune';

interface Written {
  line: readonly Point[];
  letter: Letter;
  /** How much later than the letter's note it lands. */
  late: number;
  /** Where on the rim of the wheel the light of its colour is then, and where it leaves the rim, in degrees. */
  rim: readonly [from: number, to: number];
  /** Where it comes from when it meets the letter. */
  comes: Point;
}

/** The edges that light writes. Each light leaves the wheel with the clock, from its own colour: those of the
 *  outer letters come from below, those of the inner ones from above. */
const WRITTEN: readonly Written[] = [
  { line: OUTLINES.k, letter: 'k', late: 0, rim: [-54, -74], comes: COMES.k },
  { line: OUTLINES.r, letter: 'r', late: 0, rim: [212, 186], comes: COMES.r },
  { line: OUTLINES.rHole, letter: 'r', late: 0.05, rim: [216, 192], comes: [-70, 120] },
  { line: OUTLINES.m, letter: 'm', late: 0, rim: [118, 86], comes: COMES.m },
  { line: OUTLINES.a, letter: 'a', late: 0, rim: [32, 6], comes: COMES.a },
  { line: OUTLINES.aHole, letter: 'a', late: 0.05, rim: [36, 0], comes: [170, -120] },
];

/** The rim of the wheel, as far out as its ring of light. */
const RIM = 39.6;
const EVERY = 3;
const RIM_STEPS = 14;
const WAY_STEPS = RIM_STEPS + 36;

/** What a light is woven of on its way: satin, a few fibres that wander across it, and the pen that writes. */
interface Strand {
  /** Half its width. */
  wide: number;
  /** How far beside the pen it leaves, and how far it wanders to the other side. */
  off: number;
  wanders: number;
  satin: number;
}

const STRANDS: readonly Strand[] = [
  { wide: 9, off: 0, wanders: 0, satin: 1 },
  { wide: 4.5, off: 8, wanders: -13, satin: 1 },
  { wide: 0.6, off: -9, wanders: 17, satin: 0 },
  { wide: 0.9, off: 11, wanders: -8, satin: 0 },
  { wide: 0.45, off: -14, wanders: 8, satin: 0 },
];

/** Half the width of a light when it writes. */
const PEN = 1.7;

/** The satin of the one strand that goes on to write. */
const PEN_ONLY = -1;

const toneOf = (letter: Letter, satin: number) =>
  satin > 0 ? deepLetterTone(letter) : letterTone(letter);

const away = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const moved = (p: Point, way: Point, far: number): Point => [
  p[0] + way[0] * far,
  p[1] + way[1] * far,
];

function toward(p: Point, q: Point): Point {
  const long = away(p, q);
  return [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
}

/** The same line, with a point at every few units of it. */
function spaced(line: readonly Point[]): Point[] {
  return triosOf(line).flatMap(([, p, q]) => {
    const parts = Math.max(1, Math.round(away(p, q) / EVERY));
    return Array.from({ length: parts }, (_, j): Point => {
      return [mix(p[0], q[0], j / parts), mix(p[1], q[1], j / parts)];
    });
  });
}

const middleOf = (line: readonly Point[]): Point => [
  line.reduce((sum, [x]) => sum + x, 0) / line.length,
  line.reduce((sum, [, y]) => sum + y, 0) / line.length,
];

/** How many points further than once around a light goes, so that it closes its line where it began. */
const CLOSES = 10;

/** Where a light meets a line, and which way it runs along it from there. */
interface Meeting {
  line: readonly Point[];
  at: Point;
  on: Point;
}

/** Once around a line, from where a light that comes from there meets it: near, and already on its way along it. */
function around(line: readonly Point[], from: Point): Meeting {
  const middle = middleOf(line);
  const way = toward(from, middle);
  const near = Math.min(...line.map((p) => away(p, from)));
  const size = Math.max(...line.map((p) => away(p, middle)));
  const runs = [line, [...line].reverse()].flatMap((run) =>
    triosOf(run).map(([, at, next], i) => {
      const on = toward(at, next);
      const fits = on[0] * way[0] + on[1] * way[1] - (1.1 * (away(at, from) - near)) / size;
      return { run, i, at, on, fits };
    }),
  );
  const { run, i, at, on } = runs.reduce((best, one) => (one.fits > best.fits ? one : best), {
    run: line,
    i: 0,
    at: from,
    on: way,
    fits: Number.NEGATIVE_INFINITY,
  });
  return { line: [...run.slice(i), ...run, ...run].slice(0, run.length + CLOSES), at, on };
}

const onRim = (degrees: number): Point => {
  const turn = (degrees * Math.PI) / 180;
  return [RIM * Math.cos(turn), RIM * Math.sin(turn)];
};

/** Along the rim of the wheel with the clock, off it the way it was going, and in a bow to the letter. */
function wayTo({ at, on }: Meeting, [from, to]: Written['rim']): Point[] {
  const start = onRim(to);
  const far = away(start, at);
  const off = moved(start, [start[1] / RIM, -start[0] / RIM], far * 0.55);
  const bow: Bow = [start, off, moved(at, on, -far * 0.5), at];
  return Array.from({ length: WAY_STEPS }, (_, i) =>
    i < RIM_STEPS
      ? onRim(mix(from, to, i / RIM_STEPS))
      : bowAt(bow, (i - RIM_STEPS) / (WAY_STEPS - RIM_STEPS)),
  );
}

/** How much of its width fits in the bend at a point of a way. */
function bendAt(path: readonly Point[], i: number): number {
  const [p, q, r] = [path[i - 1], path[i], path[i + 1]];
  if (!p || !q || !r) {
    return 1;
  }
  const [one, two] = [toward(p, q), toward(q, r)];
  const bend = Math.abs(one[0] * two[1] - one[1] * two[0]);
  return Math.min(1, away(q, r) / Math.max(bend, 0.001) / 34);
}

/** How far to each side of a step its bends count. */
const REACH = 4;

const bendsOn = (path: readonly Point[]): number[] =>
  Array.from({ length: WAY_STEPS + REACH * 2 + 1 }, (_, i) => bendAt(path, i - REACH));

/** How much of its width a light may have at a step of its way: less where it bends, or it would fold over. */
function roomAt(bends: readonly number[], i: number): number {
  const near = i <= WAY_STEPS ? bends.slice(i, i + REACH * 2 + 1) : [1];
  return near.reduce((sum, room) => sum + room, 0) / near.length;
}

/** A step of what a light runs along: how far it is from the first, and what is beside it. */
interface Step {
  at: Point;
  gone: number;
  out: Point;
  room: number;
  /** How much of the way to the letter is behind it, from 0 to 1. */
  flown: number;
}

interface Way {
  steps: readonly Step[];
  /** How far from the first step the letter is, and the last. */
  far: readonly [letter: number, last: number];
}

function wayOf({ line, comes, rim }: Written): Way {
  const meeting = around(spaced(line), comes);
  const path = [...wayTo(meeting, rim), ...meeting.line];
  const bends = bendsOn(path);
  let [letter, gone] = [0, 0];
  const steps = path.map((at, i): Step => {
    const [before, after] = [path[i - 1] ?? at, path[i + 1] ?? at];
    const on = toward(before, after);
    const flown = within((i - RIM_STEPS) / (WAY_STEPS - RIM_STEPS));
    gone += away(before, at);
    letter = i <= WAY_STEPS ? gone : letter;
    return { at, gone, out: [-on[1], on[0]], room: roomAt(bends, i), flown };
  });
  return { steps, far: [letter, gone] };
}

const spreadAt = ({ flown, room }: Step) =>
  Math.sin(Math.PI * (0.1 + 0.9 * flown)) ** 0.9 * (1.25 - 0.75 * flown) * room;

/** Where one strand of a light is, at each step of its way. */
function strandOn({ wide, off, wanders, satin }: Strand): Band<Step>['at'] {
  return (step, side) => {
    const { at, gone, out, flown } = step;
    const spread = spreadAt(step);
    const [x, y] = moved(at, out, (off + wanders * flown) * spread);
    const broad = satin === PEN_ONLY ? wide : wide * spread;
    return [x, y, gone, out[0] * broad, out[1] * broad, side];
  };
}

function strandsOf(written: Written, n: number): Band<Step>[] {
  const { letter, late } = written;
  const { steps, far } = wayOf(written);
  const timed = [...far, NOTES[letter] + late];
  const strands = [...STRANDS, { wide: PEN, off: 0, wanders: 0, satin: PEN_ONLY }];
  return strands.map((strand, i) => ({
    steps: strand.satin === PEN_ONLY ? steps : steps.slice(0, WAY_STEPS + 1),
    own: [...timed, strand.satin, chance(n * 7 + i), ...toneOf(letter, strand.satin)],
    at: strandOn(strand),
  }));
}

/** The numbers of each point of `threads`. */
export const THREAD: Layout = [
  ['aAt', 3],
  ['aOut', 3],
  ['aKind', 4],
  ['aTone', 4],
];

/** The lights that leave the wheel and run once around each letter. */
export const threads = () =>
  bandsOf(
    THREAD,
    WRITTEN.flatMap((written, n) => strandsOf(written, n)),
  );
