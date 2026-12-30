import { LEANS, type Stand } from '#site/lib/devices/plan';
import type { Framing, Framings } from '#site/lib/scene/stage-view';

/** What can stand on the stage of the download page. */
export type StageId =
  | 'television'
  | 'handheld'
  | 'phone'
  | 'slates'
  | 'laptop'
  | 'disks'
  | 'server';

/** What the screens of each show: the films of the reel, a picture of one, or nothing. */
export const STAGE_FILMS: Readonly<Record<StageId, 'reel' | 'still' | null>> = {
  television: 'reel',
  handheld: 'still',
  phone: 'reel',
  slates: 'reel',
  laptop: 'reel',
  disks: null,
  server: null,
};

/** The same in a wide picture and on a phone: the stage always has the same shape. */
const same = (framing: Framing): Framings => ({ wide: framing, tall: framing });

export const STAGE_FRAMINGS: Readonly<Record<StageId, Framings>> = {
  television: same({ across: 3.7, tall: 2.5, middle: 0.8 }),
  handheld: same({ across: 1.24, tall: 0.8, middle: 0.17, above: 0.12 }),
  phone: same({ across: 1.02, tall: 0.8, middle: 0.27 }),
  slates: same({ across: 1.5, tall: 0.96, middle: 0.25 }),
  laptop: same({ across: 1.72, tall: 1.1, middle: 0.32, above: 0.12 }),
  disks: same({ across: 1.6, tall: 1, middle: 0.27, above: 0.13 }),
  server: same({ across: 2.5, tall: 1.1, middle: 0.27, above: 0.13 }),
};

/** Alone, each is turned a little, so that its side is seen too. */
export const STANDS = {
  handheld: { at: [0, 0.1831, 0], turn: -24, lean: LEANS.handheld },
  phone: { at: [0, 0.2556, 0], turn: -20, lean: LEANS.phone },
  tablet: { at: [-0.14, 0.2505, -0.08], turn: 12, lean: LEANS.tablet },
  phoneBeside: { at: [0.36, 0.2556, 0.16], turn: -16, lean: LEANS.phone },
  laptop: { at: [0, 0.37, -0.12], turn: 18, lean: LEANS.laptop },
} as const satisfies Record<string, Stand>;
