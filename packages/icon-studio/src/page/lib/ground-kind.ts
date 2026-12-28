import { inOrder, TO_THE_CORNERS } from '../../design/ground';
import { type Ground, MAX_STOPS, type Stop } from '../../design/icon-design';
import { inkOf, shadeOf } from './ink-space';

function lighter(ink: string): string {
  const { hue, depth, light } = shadeOf(ink);
  return inkOf({ hue: (hue + 24) % 360, depth: depth * 0.8, light: Math.min(1, light + 0.25) });
}

const stopsOf = (ground: Ground): Stop[] =>
  ground.kind === 'plain'
    ? [
        { ink: ground.ink, at: 0 },
        { ink: lighter(ground.ink), at: 1 },
      ]
    : inOrder(ground.stops);

/** The same colours on a ground of another kind. */
export function groundAs(kind: Ground['kind'], ground: Ground): Ground {
  if (ground.kind === kind) {
    return ground;
  }
  const stops = stopsOf(ground);
  if (kind === 'plain') {
    return { kind, ink: stops[0]?.ink ?? '#000000' };
  }
  return kind === 'linear'
    ? { kind, stops, angle: 45 }
    : { kind, stops, x: 0.5, y: 0.5, reach: TO_THE_CORNERS };
}

const halfway = (a: string, b: string) =>
  `#${[1, 3, 5]
    .map((at) => {
      const channelOf = (ink: string) => Number.parseInt(ink.slice(at, at + 2), 16);
      return Math.round((channelOf(a) + channelOf(b)) / 2)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`.toUpperCase();

/** One more colour, in the middle of the widest gap between two. */
export function withOneMore(stops: readonly Stop[]): Stop[] {
  const ordered = inOrder(stops);
  if (ordered.length >= MAX_STOPS) {
    return ordered;
  }
  const pairs = ordered.flatMap((from, place) =>
    ordered.slice(place + 1, place + 2).map((to) => [from, to] as const),
  );
  const [widest] = pairs.toSorted(([a, b], [c, d]) => d.at - c.at - (b.at - a.at));
  if (!widest) {
    return ordered;
  }
  const [from, to] = widest;
  const between = { ink: halfway(from.ink, to.ink), at: (from.at + to.at) / 2 };
  return inOrder([...ordered, between]);
}
