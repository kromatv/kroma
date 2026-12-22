import type { KromaClient } from '@kromatv/client';
import { useEffect, useState } from 'react';
import type { Connection } from '#tv/shared/providers/connection';
import { createPreviewPublisher } from '#tv/shared/preview';

const QUIET_MS = 1500;

/** Keeps the television's own home screen offering what the catalogue holds,
 * once it has settled. */
export function usePreviewRow(
  client: KromaClient | null,
  { status, movies }: Pick<Connection, 'status' | 'movies'>,
) {
  const [publish] = useState(createPreviewPublisher);

  useEffect(() => {
    if (status !== 'ready' || !client) {
      return undefined;
    }
    const timer = setTimeout(() => void publish(client, movies), QUIET_MS);
    return () => clearTimeout(timer);
  }, [status, client, movies, publish]);
}
