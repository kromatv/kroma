import { useEffect, useState } from 'react';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';

/** The speed the title plays at. An engine built again, which `surfaceNonce`
 * counts, takes the speed of the one before it. */
export function useEngineRate({
  engineRef,
  surfaceNonce,
}: Pick<Playback, 'engineRef' | 'surfaceNonce'>) {
  const [rate, setRate] = useState(1);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- audited - the nonce IS the trigger
  useEffect(() => {
    engineRef.current?.setRate?.(rate);
  }, [engineRef, rate, surfaceNonce]);
  return { rate, setRate };
}
