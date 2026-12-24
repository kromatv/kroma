import { FrostLens } from '#ui/components/atoms/frost';
import { styles, useStyles } from '#ui/core';
import type { LensRect, NavPillTone } from './nav-pill-context';

const TRAVEL_MS = 260;
const CHASE_MS = 160;

interface LensProps {
  rect: LensRect | null;
  chase: boolean;
  tone: NavPillTone;
  slideX?: boolean;
}

/** The lens that travels to the item under it. The Root owns it: it is one
 *  box crossing the whole capsule, so no item can draw it. */
function Lens({ rect, chase, tone, slideX = true }: Readonly<LensProps>) {
  const s = useStyles(sDefinition);
  const fill = useStyles(fillDefinition);
  return (
    <FrostLens
      rect={rect}
      swells
      held={chase}
      durationMs={chase ? CHASE_MS : TRAVEL_MS}
      slideX={slideX}
      style={[s.lens, fill[tone]]}
    />
  );
}

const sDefinition = styles({
  lens: { absolute: true, radius: 'pill', willChange: 'transform' },
});

const fillDefinition = styles({ accent: { bg: 'accentSoft' }, neutral: { bg: 'tint/12' } });

export { Lens };
