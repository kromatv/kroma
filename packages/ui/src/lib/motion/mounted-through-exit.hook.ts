import { useEffect, useState } from 'react';

/** True while `shown`, and for `ms` after it: what keeps a surface in the tree until its exit has played. */
export function useMountedThroughExit({
  shown,
  ms,
}: Readonly<{ shown: boolean; ms: number }>): boolean {
  const [mounted, setMounted] = useState(shown);
  if (shown && !mounted) {
    setMounted(true);
  }
  useEffect(() => {
    if (shown) {
      return undefined;
    }
    const out = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(out);
  }, [shown, ms]);
  return mounted;
}
