import { type AmbientFrame, type AmbientRect, sameRect } from './frame';

const BAR_LEVEL = 20;
const MIN_BAR_LINES = 2;
const MAX_BAR = 0.2;
const SETTLE_MS = 3000;
const EDGE_STEPS = 4;

interface Line {
  start: number;
  step: number;
  count: number;
}

interface LineLevel {
  peak: number;
  sum: number;
}

function lineLevel(frame: AmbientFrame, line: Line): LineLevel {
  let peak = 0;
  let sum = 0;
  for (let k = 0; k < line.count; k += 1) {
    const i = (line.start + k * line.step) * 4;
    const level = Math.max(frame.data[i] ?? 0, frame.data[i + 1] ?? 0, frame.data[i + 2] ?? 0);
    peak = Math.max(peak, level);
    sum += level;
  }
  return { peak, sum };
}

const row = (frame: AmbientFrame, y: number): Line => ({
  start: y * frame.width,
  step: 1,
  count: frame.width,
});

const column = (frame: AmbientFrame, x: number): Line => ({
  start: x,
  step: frame.width,
  count: frame.height,
});

function edgeCover(edge: LineLevel, inner: LineLevel): number {
  if (inner.sum <= 0) {
    return 1;
  }
  return Math.min(1, Math.round((EDGE_STEPS * edge.sum) / inner.sum) / EDGE_STEPS);
}

interface Bar {
  lines: number;
  depth: number;
}

function sideBar(limit: number, level: (step: number) => LineLevel): Bar {
  let lines = 0;
  while (lines < limit && level(lines).peak <= BAR_LEVEL) {
    lines += 1;
  }
  return { lines, depth: lines + 1 - edgeCover(level(lines), level(lines + 1)) };
}

function barDepth(count: number, level: (index: number) => LineLevel): number {
  const limit = Math.floor(count * MAX_BAR);
  const start = sideBar(limit, level);
  const end = sideBar(limit, (step) => level(count - 1 - step));
  if (Math.min(start.lines, end.lines) < MIN_BAR_LINES) {
    return 0;
  }
  return Math.min(start.depth, end.depth);
}

/**
 * Where the picture is once the black bars burned into the frame are set aside.
 * Bars are taken as equal on both sides, and a bar line must be black across its
 * whole length, so a dark scene, a subtitle in the bar or a fade reads as less
 * bar rather than more. The line where a bar meets the picture is read for how
 * much of it is lit, so the edge lands within a quarter of a line. Null when the
 * frame is too dark to tell.
 */
export function findPicture(frame: AmbientFrame): AmbientRect | null {
  if (lineLevel(frame, row(frame, Math.floor(frame.height / 2))).peak <= BAR_LEVEL) {
    return null;
  }
  const rows = barDepth(frame.height, (y) => lineLevel(frame, row(frame, y)));
  const columns = barDepth(frame.width, (x) => lineLevel(frame, column(frame, x)));
  return {
    x: columns / frame.width,
    y: rows / frame.height,
    w: 1 - (2 * columns) / frame.width,
    h: 1 - (2 * rows) / frame.height,
  };
}

/** The picture a viewer is shown, and the bars that are waiting to be believed. */
export interface PictureWatch {
  picture: AmbientRect;
  candidate: AmbientRect | null;
  since: number;
}

function cover(a: AmbientRect, b: AmbientRect): AmbientRect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  };
}

/**
 * The picture after one more look. Bars that shrink are believed at once, since
 * drawing over the picture is the one mistake that shows; bars that grow are
 * believed only once the same ones have held for a few seconds.
 */
export function settlePicture(
  watch: PictureWatch,
  seen: AmbientRect | null,
  at: number,
): PictureWatch {
  if (!seen) {
    return watch;
  }
  const widened = cover(watch.picture, seen);
  if (sameRect(seen, widened)) {
    return { picture: widened, candidate: null, since: at };
  }
  const held = watch.candidate !== null && sameRect(watch.candidate, seen);
  const since = held ? watch.since : at;
  if (at - since >= SETTLE_MS) {
    return { picture: seen, candidate: null, since: at };
  }
  return { picture: widened, candidate: seen, since };
}
