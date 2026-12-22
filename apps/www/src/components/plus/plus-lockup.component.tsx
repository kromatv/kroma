import { Lockup } from '#site/components/lockup.component';
import { PlusMark } from '#site/components/plus/plus-mark.component';

/** The KROMA lockup with the plus of the licence after it. */
export function PlusLockup({ className = 'h-7' }: Readonly<{ className?: string }>) {
  return (
    <span role="img" aria-label="KROMA+" dir="ltr" className={`inline-flex ${className}`}>
      <Lockup className="h-full" />
      <PlusMark className="h-full w-auto" />
    </span>
  );
}
