import { FrostLens, useWearsGlass } from '#ui/components/atoms/frost';
import { onPaper, styles, useStyles, useTheme } from '#ui/core';
import type { LensRect, NavPillTone } from './nav-pill-context';

const TRAVEL_MS = 260;
const CHASE_MS = 160;

interface LensProps {
  rect: LensRect | null;
  chase: boolean;
  tone: NavPillTone;
  slideX?: boolean;
}

function useLensFill(tone: NavPillTone): NavPillTone | 'smoked' {
  const onGlass = useWearsGlass();
  const theme = useTheme();
  return tone === 'neutral' && onGlass && !onPaper(theme) ? 'smoked' : tone;
}

/** The lens that travels to the item under it. The Root owns it: it is one
 *  box crossing the whole capsule, so no item can draw it. */
function Lens({ rect, chase, tone, slideX = true }: Readonly<LensProps>) {
  const s = useStyles(sDefinition);
  const paint = useStyles(fillDefinition);
  const fill = useLensFill(tone);
  return (
    <FrostLens
      rect={rect}
      swells
      held={chase}
      durationMs={chase ? CHASE_MS : TRAVEL_MS}
      slideX={slideX}
      style={[s.lens, paint[fill]]}
    />
  );
}

const sDefinition = styles({
  lens: { absolute: true, radius: 'pill', willChange: 'transform' },
});

const fillDefinition = styles({
  accent: { bg: 'accentSoft' },
  neutral: { bg: 'tint/12' },
  smoked: { bg: 'surface1/30' },
});

export { Lens };
