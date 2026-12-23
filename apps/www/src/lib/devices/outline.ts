import { Path, Shape } from 'three';

/** The outline of a screen: how wide and tall it is and how round its corners are, in metres. */
export interface Outline {
  wide: number;
  tall: number;
  round: number;
  /** How round the two below are. Defaults to `round`. */
  below?: number;
}

/** Draws an outline around 0. */
function draw<Line extends Path>(line: Line, { wide, tall, round }: Outline): Line {
  const [x, y] = [wide / 2, tall / 2];
  line.moveTo(round - x, -y);
  line.lineTo(x - round, -y);
  line.absarc(x - round, round - y, round, -Math.PI / 2, 0, false);
  line.lineTo(x, y - round);
  line.absarc(x - round, y - round, round, 0, Math.PI / 2, false);
  line.lineTo(round - x, y);
  line.absarc(round - x, y - round, round, Math.PI / 2, Math.PI, false);
  line.lineTo(-x, round - y);
  line.absarc(round - x, round - y, round, Math.PI, 1.5 * Math.PI, false);
  return line;
}

/** A plate with this outline. */
export function plateOf(outline: Outline): Shape {
  return draw(new Shape(), outline);
}

/** The same with a hole in it, `border` metres from its edge. */
export function frameOf({ wide, tall, round }: Outline, border: number): Shape {
  const frame = plateOf({ wide, tall, round });
  frame.holes.push(
    draw(new Path(), {
      wide: wide - 2 * border,
      tall: tall - 2 * border,
      round: round - border,
    }),
  );
  return frame;
}
