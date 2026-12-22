import { KROMA_PLUS } from '@kromatv/ui/lockup';

/** The plus of KROMA+: four blades of the wheel that meet in one point, their tips on its rim.
 *  As tall as the lockup it follows, with the space between them on its left. */
export function PlusMark({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox={KROMA_PLUS.viewBox} className={className} aria-hidden>
      {KROMA_PLUS.colors.map((color, turn) => (
        <path
          key={color}
          d={KROMA_PLUS.blade}
          fill={color}
          transform={`rotate(${turn * 90} 50 50)`}
        />
      ))}
    </svg>
  );
}
