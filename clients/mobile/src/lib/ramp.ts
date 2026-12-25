import { gradient } from '@kromatv/ui/kit';

/** A view's background going through `colors` from one of its sides to the one
 *  named. A color takes its place on the way as CSS writes it: `#000 70%`. */
export function rampTo(side: 'bottom' | 'right', colors: readonly string[]) {
  return gradient(`linear-gradient(to ${side}, ${colors.join(', ')})`);
}
