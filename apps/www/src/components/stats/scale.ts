// Four gridlines read best; three or five are taken when they land on a rounder step.
const LINE_COUNTS = [4, 5, 3];
const STEPS = [1, 2, 5];
const POWERS = 12;

interface Scale {
  top: number;
  lines: number;
}

/** The axis to draw for a series peaking at `peak`: a round top, a whole-number
 * step, and as little empty plot above the data as those two allow. */
export function scaleFor(peak: number): Scale {
  let best: Scale = { top: Number.POSITIVE_INFINITY, lines: 4 };
  for (let power = 0; power < POWERS; power++) {
    for (const digit of STEPS) {
      const step = digit * 10 ** power;
      for (const lines of LINE_COUNTS) {
        const top = step * lines;
        if (top >= Math.max(peak, 1) && top < best.top) {
          best = { top, lines };
        }
      }
    }
  }
  return best;
}
