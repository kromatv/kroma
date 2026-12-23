import { MathUtils } from 'three';
import type { Framings } from '#site/lib/scene/stage-view';

export const APPS = 7;

/** When the seven start to come together, and when the one that they became lets them go. */
const TOGETHER = 2.4;
const APART = 12;
const PERIOD = 13.4;

/** The scene opens on the one, like its still picture. */
export const OPENS_AT = 8.5;

const GOES = 1.1;
const NEXT = 0.12;

/** What an app looks like on its way: 0 in its own place, 1 in the middle and gone. */
export interface Going {
  way: number;
  size: number;
}

function smooth(share: number): number {
  return MathUtils.smootherstep(share, 0, 1);
}

/** Those at the ends go first and come back last. */
function turnOf(app: number): number {
  return (APPS - 1) / 2 - Math.abs(app - (APPS - 1) / 2);
}

export function goingAt(app: number, seconds: number): Going {
  const now = seconds % PERIOD;
  const wait = NEXT * turnOf(app);
  const gone = smooth((now - TOGETHER - wait) / GOES);
  const back = smooth((now - APART - 0.1 - wait) / GOES);
  const way = gone * (1 - back);
  return { way, size: 1 - 0.92 * way ** 3 };
}

/** How much of the one is there, from 0 to 1. It grows a little too far, and settles. */
export function oneAt(seconds: number): number {
  const now = seconds % PERIOD;
  const comes = MathUtils.clamp((now - TOGETHER - GOES + 0.15) / 0.75, 0, 1);
  const leaves = smooth((now - APART) / 0.45);
  const past = comes - 1;
  return (1 + 2.4 * past ** 3 + 1.4 * past ** 2) * (1 - leaves);
}

/** How bright the wall is in the light of the one. */
export function lightAt(seconds: number): number {
  const now = seconds % PERIOD;
  const comes = smooth((now - TOGETHER - GOES + 0.1) / 1.3);
  return comes * (1 - smooth((now - APART + 0.2) / 0.7));
}

export const FRAMINGS: Framings = {
  wide: { across: 7.7, tall: 2.6, middle: 0.82 },
  tall: { across: 3.75, tall: 3.4, middle: 1.12 },
};

/** How high the one is above the floor, and the seven when they go to it. */
export const HIGH = 0.98;

/** Where the middle of each app is, in a wide picture and in the one of a phone. */
export const PLACES = {
  wide: Array.from({ length: APPS }, (_, app) => [(app - 3) * 1.06, 0.86] as const),
  tall: Array.from({ length: APPS }, (_, app) =>
    app < 4 ? ([(app - 1.5) * 0.88, 1.62] as const) : ([(app - 5) * 0.88, 0.62] as const),
  ),
} as const;

/** How many times larger an app is there than its model. */
export const LARGER = { wide: 1.42, tall: 1.34 } as const;
