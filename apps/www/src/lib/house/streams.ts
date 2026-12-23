import { CurvePath, type Vector3 } from 'three';
import { byTheBench } from '#site/lib/house/bench';
import { OUTSIDE, type ScreenName, type Spot } from '#site/lib/house/plan';
import { Stream } from '#site/lib/house/stream';
import type { Shape } from '#site/lib/house/view';
import { wayThroughTheAir, wayTo } from '#site/lib/house/ways';

/** Where the phone is, from the middle of the one that holds it, before it is made larger. */
const IN_ITS_HAND: Spot = [0.36, 0.42, 0.16];

/** Metres that each stream is ahead of the first one, so that they do not leave together. */
const AHEAD: Record<ScreenName, number> = { television: 0, tablet: 0.55, laptop: 1.05, phone: 0.3 };

function phoneAt(shape: Shape): Spot {
  const { at, size } = OUTSIDE;
  const [right, up, near] = IN_ITS_HAND;
  return byTheBench([at[0] + right * size, at[1] + up * size, at[2] + near * size], shape);
}

function wayToThePhone(shape: Shape): CurvePath<Vector3> {
  const path = wayTo('phone');
  path.add(wayThroughTheAir(phoneAt(shape), shape));
  return path;
}

/** What goes to each of the four screens, in the order the shaders count them. */
export function streamsOf(shape: Shape): Stream[] {
  const way = (screen: ScreenName) => (screen === 'phone' ? wayToThePhone(shape) : wayTo(screen));
  const screens: ScreenName[] = ['television', 'tablet', 'laptop', 'phone'];
  return screens.map((screen) => new Stream(screen, way(screen), AHEAD[screen]));
}
