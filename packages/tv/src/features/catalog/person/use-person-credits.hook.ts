import type { KromaClient } from '@kromatv/client';
import type { SearchHit } from '@kromatv/client/media';
import { useEffect, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';

/** One person's library credits, as far as the server has answered. `titles`
 *  is null until it answers and after a failed lookup; `retry` asks again,
 *  and the failure stays on screen (`retrying`) until the new answer. A screen
 *  keys its focus entry on `attempt`, so the titles a retry brings take the
 *  focus. */
export interface PersonCredits {
  titles: SearchHit[] | null;
  failed: boolean;
  retry: () => void;
  retrying: boolean;
  attempt: number;
}

interface Settled {
  client: KromaClient;
  name: string;
  attempt: number;
  titles: SearchHit[] | null;
}

function answerFor(client: KromaClient, name: string, settled: Settled | null): Settled | null {
  return settled?.client === client && settled.name === name ? settled : null;
}

/** A person's library credits, with a way to ask again when the lookup fails. */
export function usePersonCredits(name: string): PersonCredits {
  const client = useClient();
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(() => {
    let cancelled = false;
    const settle = (titles: SearchHit[] | null) => {
      if (!cancelled) {
        setSettled({ client, name, attempt, titles });
      }
    };
    client.media.people(name).then(
      (res) => settle(res.results),
      () => settle(null),
    );
    return () => {
      cancelled = true;
    };
  }, [client, name, attempt]);

  const current = answerFor(client, name, settled);
  return {
    titles: current?.titles ?? null,
    failed: current?.titles === null,
    retry: () => setAttempt((n) => n + 1),
    retrying: current !== null && current.attempt !== attempt,
    attempt,
  };
}
