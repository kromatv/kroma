import { useEffect, useState } from 'react';
import { WakeKeeper } from './wake-keeper';

/** One {@link WakeKeeper} for the provider's lifetime, handed back on unmount. */
export function useWakeKeeper(): WakeKeeper {
  const [keeper] = useState(() => new WakeKeeper());
  useEffect(() => keeper.release, [keeper]);
  return keeper;
}
