import { color } from '@kromatv/ui/kit';

const EASED = ['bg', 'bg/96', 'bg/85', 'bg/68', 'bg/50', 'bg/32', 'bg/15', 'bg/4', 'bg/0'] as const;

/** The layer of a veil that gives a picture back to the page: the page's own colour, whole at `from`
 *  percent and gone at `to`, eased at both ends so that no line shows where it starts. */
export function melt(angle: number, { from = 0, to }: { from?: number; to: number }): string {
  const step = (to - from) / (EASED.length - 1);
  const stops = EASED.map((shade, at) => `${color(shade)} ${(from + step * at).toFixed(1)}%`);
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}
