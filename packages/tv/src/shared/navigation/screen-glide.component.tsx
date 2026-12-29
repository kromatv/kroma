import {
  ease,
  GlideView,
  styles,
  useDirection,
  usePainted,
  useReducedMotion,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useScreenMove } from './moves-context';
import type { DrawnScreen } from './screen-scope.component';
import { type Away, comesFrom, goesTo, IN_PLACE, type ScreenMove } from './screen-moves';

const LEAVE_MS = 130;
const ARRIVE_MS = 300;

const s = styles({
  screen: { fill: true, pointerEvents: 'box-none' },
  ready: { display: 'none' },
});

interface Place {
  at: Away;
  opacity: number;
  ms: number;
}

const RESTING: Place = { at: IN_PLACE, opacity: 1, ms: ARRIVE_MS };

interface Drawn {
  name: string;
  arrived: boolean;
}

function placeOf(move: ScreenMove | null, { name, arrived }: Drawn): Place {
  if (!move || move.box) {
    return RESTING;
  }
  if (move.from.key === name) {
    return { at: goesTo(move.course), opacity: 0, ms: LEAVE_MS };
  }
  return arrived ? RESTING : { at: comesFrom(move.course), opacity: 0, ms: 0 };
}

interface ScreenGlideProps {
  /** The key of the screen in the history. */
  name: string;
  as: DrawnScreen['as'];
  children: ReactNode;
}

/** A screen that comes in from where it is told to be, and leaves as soon as another is asked for,
 *  while that one is still being drawn. */
export function ScreenGlide({ name, as, children }: Readonly<ScreenGlideProps>) {
  const arrived = usePainted({ ready: as === 'front' });
  const { at, opacity, ms } = placeOf(useScreenMove(), { name, arrived });
  const way = useDirection() === 'rtl' ? -1 : 1;
  const flat = useReducedMotion();
  const left = as === 'left';

  return (
    <GlideView
      x={flat ? 0 : at.x * way}
      y={flat ? 0 : at.y}
      opacity={left ? 0 : opacity}
      ms={ms}
      easing={ease.out}
      still={left || ms === 0}
      style={[s.screen, as === 'ready' ? s.ready : null]}
    >
      {children}
    </GlideView>
  );
}
