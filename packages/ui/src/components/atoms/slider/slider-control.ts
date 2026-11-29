import { defineControl, type ReasonOf, typed } from '#ui/lib/control';
import { placed, type SliderState, sameValues, steppedBy, withThumbAt } from './slider-values';

type Moved = { value?: readonly number[] };

function answer(now: SliderState, move: (from: SliderState) => readonly number[]): Moved {
  const from = { min: now.min, max: now.max, step: now.step, value: placed(now) };
  const next = move(from);
  return sameValues(next, from.value) ? {} : { value: next };
}

/** A slider's values, one per thumb. Every action holds a thumb between its
 *  neighbours and snaps it to `step`, and answers nothing when it cannot move. */
export const sliderControl = defineControl('slider', {
  state: { value: typed<readonly number[]>([0]) },
  options: { min: 0, max: 100, step: 1 },
  actions: {
    increment: (now, thumb: number, steps?: number) =>
      answer(now, (from) => steppedBy(from, thumb, steps ?? 1)),
    decrement: (now, thumb: number, steps?: number) =>
      answer(now, (from) => steppedBy(from, thumb, -(steps ?? 1))),
    moveThumb: (now, thumb: number, to: number) =>
      answer(now, (from) => withThumbAt(from, thumb, to)),
  },
  reasons: ['drag', 'track'],
});

/** Why the values moved: `drag` or `track` for a pointer, an action's name for a
 *  key or a tool, `set` for a setter given none. */
export type SliderReason = ReasonOf<typeof sliderControl>;
