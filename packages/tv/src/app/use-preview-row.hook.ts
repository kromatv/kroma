import type { KromaClient } from '@kromatv/client';
import { useEffect, useState } from 'react';
import type { Loaded } from '#tv/app/use-loaded-titles.hook';
import { createPreviewPublisher } from '#tv/shared/preview';

const QUIET_MS = 1500;

/** Keeps the television's own home screen offering what the catalogue holds,
 * once it has settled. */
export function usePreviewRow(client: KromaClient | null, { from, movies }: Loaded) {
  const [publish] = useState(createPreviewPublisher);

  useEffect(() => {
    if (!client || from !== client) {
      return undefined;
    }
    const timer = setTimeout(() => void publish(client, movies), QUIET_MS);
    return () => clearTimeout(timer);
  }, [client, from, movies, publish]);
}
