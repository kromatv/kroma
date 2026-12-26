import { HUB, LOGO_WIDTH } from './lettering';
import type { Scene } from './score';

/** How far away the logo stands. */
const DEEP = 3.7;

/** How far from the middle of the open wheel everything behind it is clear. */
const INSIDE = 24;

/** How the film sits on a screen, for its shape: the width over the height. */
export interface Stage {
  shape: number;
  /** Half the height of what is seen, one away. */
  tall: number;
  /** The size of a unit of the logo's drawing. */
  unit: number;
  /** Half the logo's width, in half heights of the screen. */
  reach: number;
  /** Where the middle of the wheel is, from the middle of the screen. */
  hub: number;
  /** How much larger the wheel has to be for all of the screen to be inside of it. */
  whole: number;
}

/** Fits the film to a screen: the logo is wider on an upright one. */
export function stageOf(wide: number, high: number): Stage {
  const shape = wide / high;
  const isUpright = shape < 1;
  const tall = Math.tan(((isUpright ? 34 : 25) * Math.PI) / 180);
  const share = isUpright ? 0.8 : Math.min(0.62, 1.15 / shape);
  const unit = (share * 2 * tall * shape * DEEP) / LOGO_WIDTH;
  return {
    shape,
    tall,
    unit,
    whole: (Math.hypot(shape, 1) * DEEP * tall) / (INSIDE * unit),
    reach: share * shape,
    hub: share * ((2 * HUB[0]) / LOGO_WIDTH - 1),
  };
}

/** The numbers of a second of the film that hang on the shape of the screen. */
export function seenOn(stage: Stage, { aside, behind, swing, opens }: Scene) {
  const up = 1 / stage.tall;
  const turned = stage.shape < 1 ? swing * 0.4 : swing;
  return {
    lens: [up / stage.shape, up],
    shift: [stage.hub * aside, 0],
    place: [stage.unit, DEEP, turned],
    hole: [0.425 * stage.whole ** opens],
    gate: [stage.unit, DEEP / stage.whole ** opens, turned],
    behind: [0.3 * stage.reach, behind],
  };
}
