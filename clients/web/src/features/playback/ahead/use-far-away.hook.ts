import { isFarAway } from '@kromatv/core';
import { useEffect, useState } from 'react';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

/** Whether the server is found to be far away: false until it is measured. */
export function useFarAway(): boolean {
  const { route } = useKromaClient();
  const [far, setFar] = useState(false);
  useEffect(() => {
    void isFarAway(route.media()).then(setFar);
  }, [route]);
  return far;
}
