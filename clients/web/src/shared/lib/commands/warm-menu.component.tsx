import { useStableCallback } from '@kromatv/ui/kit';
import { type ComponentType, Suspense, useEffect, useState } from 'react';

const WARM_DELAY_MS = 2000;

interface WarmMenuProps {
  load: () => Promise<ComponentType>;
  signedIn: boolean;
  open: boolean;
  onFailed: (error: unknown) => void;
}

/** Draws the command menu while it is open, once `load` has fetched it: a moment
 *  after sign-in, or at once when it is opened first. A load that fails is tried
 *  again the next time it opens. */
export function WarmMenu({ load, signedIn, open, onFailed }: Readonly<WarmMenuProps>) {
  const [Menu, setMenu] = useState<ComponentType | null>(null);

  const warm = useStableCallback(() => {
    load()
      .then((menu) => setMenu(() => menu))
      .catch(onFailed);
  });

  useEffect(() => {
    if (!signedIn) {
      return undefined;
    }
    const timer = setTimeout(warm, WARM_DELAY_MS);
    return () => clearTimeout(timer);
  }, [signedIn, warm]);

  useEffect(() => {
    if (open && !Menu) {
      warm();
    }
  }, [open, Menu, warm]);

  return open && signedIn && Menu ? (
    <Suspense fallback={null}>
      <Menu />
    </Suspense>
  ) : null;
}
