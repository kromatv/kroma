import type { TextDirection } from '@kromatv/i18n';
import type { Direction } from '@kromatv/spatial-nav';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';

export interface SliderAxis {
  readonly orientation: GroupOrientation;
  readonly direction: TextDirection;
}

/** What a key asks of the focused thumb: whole steps, or one end of the range. */
export type ThumbMove = { readonly steps: number } | { readonly end: 'min' | 'max' };

const PAGE = 10;

type Steps = Readonly<Record<string, number>>;

const ALONG: Readonly<Record<GroupOrientation, Readonly<Record<TextDirection, Steps>>>> = {
  horizontal: {
    ltr: { ArrowRight: 1, ArrowLeft: -1 },
    rtl: { ArrowRight: -1, ArrowLeft: 1 },
  },
  vertical: {
    ltr: { ArrowUp: 1, ArrowDown: -1 },
    rtl: { ArrowUp: 1, ArrowDown: -1 },
  },
};

const ANYWHERE: Readonly<Record<string, ThumbMove>> = {
  PageUp: { steps: PAGE },
  PageDown: { steps: -PAGE },
  Home: { end: 'min' },
  End: { end: 'max' },
};

const ARROWS: Readonly<Partial<Record<Direction, string>>> = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
};

/** The move a keyboard key asks of a thumb. Only the arrows along the axis step
 *  it; the two across it are left to move the focus. */
export function keyMove(key: string, axis: SliderAxis): ThumbMove | null {
  const steps = ALONG[axis.orientation][axis.direction][key];
  if (steps !== undefined) {
    return { steps };
  }
  return ANYWHERE[key] ?? null;
}

/** The move a remote's direction asks of a thumb, by the same rule as the arrow keys. */
export function remoteMove(direction: Direction, axis: SliderAxis): ThumbMove | null {
  const key = ARROWS[direction];
  return key === undefined ? null : keyMove(key, axis);
}
