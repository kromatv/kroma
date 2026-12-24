import { reopenOnLostRoute } from '@kromatv/core';
import { useEffect } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Opens the stream again where it stands once the address it plays from is
 * lost, unless an MSE engine plays it: that one changes address by itself. */
export function useLostRoute(
  { hlsRef, shakaRef }: Record<'hlsRef' | 'shakaRef', { readonly current: unknown }>,
  reopenAt: (absSec: number) => void,
  getPosition: () => number,
): void {
  const { route } = useWebRuntime().client;
  useEffect(
    () =>
      reopenOnLostRoute(route, {
        follows: () => hlsRef.current !== null || shakaRef.current !== null,
        reopen: () => reopenAt(getPosition()),
      }),
    [route, hlsRef, shakaRef, reopenAt, getPosition],
  );
}
