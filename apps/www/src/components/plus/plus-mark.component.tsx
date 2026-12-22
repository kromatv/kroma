import { WHEEL_COLORS } from '@kromatv/ui/tokens';

const [coral, amber, , blue, , violet] = WHEEL_COLORS;

const BLADE = 'M50 50 L38.5 38.5 L38.5 15.36 A36.5 36.5 0 0 1 61.5 15.36 L61.5 38.5 Z';

/** The plus of KROMA+: four blades of the wheel that meet in one point, their tips on its rim.
 *  As tall as the lockup it follows, with the space between them on its left. */
export function PlusMark({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="-3 0 89.5 100" className={className} aria-hidden>
      {[coral, amber, blue, violet].map((color, turn) => (
        <path key={color} d={BLADE} fill={color} transform={`rotate(${turn * 90} 50 50)`} />
      ))}
    </svg>
  );
}
