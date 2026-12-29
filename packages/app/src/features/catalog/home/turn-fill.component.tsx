import { FillView, styles } from '@kromatv/ui/kit';
import { TURN_EVERY_MS } from './use-hero-pager.hook';

const s = styles({
  accent: { fill: true, bg: 'accent' },
  white: { fill: true, bg: 'white' },
});

interface TurnFillProps {
  turning: boolean;
  tone: keyof typeof s;
}

/** The bar of the title in view, filling as its turn runs out. Full while nothing turns it. */
export function TurnFill({ turning, tone }: Readonly<TurnFillProps>) {
  return <FillView ms={turning ? TURN_EVERY_MS : 0} style={s[tone]} />;
}
