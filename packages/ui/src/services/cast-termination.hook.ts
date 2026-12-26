import type { KromaClient } from '@kromatv/client';
import { PlaybackSessionId } from '@kromatv/client/playback';
import { useEffect } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type { GoogleCast } from './cast-google.hook';
import { watchTermination } from './playback-termination';

interface CastTermination {
  client: KromaClient | null;
  userId: string | null;
  google: Pick<GoogleCast, 'title' | 'send'>;
  onStopped: ((message: string) => void) | undefined;
}

/** Takes a title off its Google Cast TV when an administrator stops it. The
 *  server follows such a TV by the film it sends it, and names the viewing
 *  after the account and the title. */
export function useCastTermination(options: CastTermination): void {
  const { client, userId } = options;
  const { title } = options.google;
  const viewing = userId && title ? `google-cast-${userId}-${title}` : null;
  const terminate = useStableCallback((message: string) => {
    void options.google.send({ type: 'stop' });
    options.onStopped?.(message.trim());
  });
  useEffect(() => {
    if (!client || !viewing) {
      return undefined;
    }
    const session = { id: PlaybackSessionId.parse(viewing), terminate };
    return watchTermination(client, session, { baseUrl: client.baseUrl });
  }, [client, viewing, terminate]);
}
