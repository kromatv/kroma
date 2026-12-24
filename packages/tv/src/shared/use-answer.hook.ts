import type { KromaClient } from '@kromatv/client';
import { useEffect, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';

/** A question to the server. Declared outside the component, since a new one
 * asks again. */
export type Ask<Key, Value> = (client: KromaClient, key: Key) => Promise<Value>;

/** Both null until the server answers; then what it said, or why it would not. */
export interface Answer<Value> {
  value: Value | null;
  error: string | null;
}

const UNANSWERED = { value: null, error: null };

/** What the server answers about `key`, asked as the screen opens and again for
 * each new `key`, whose answer then never mixes with the last one's. */
export function useAnswer<Key, Value>(ask: Ask<Key, Value>, key: Key): Answer<Value> {
  const client = useClient();
  const [held, setHeld] = useState<(Answer<Value> & { client: KromaClient; key: Key }) | null>(
    null,
  );

  useEffect(() => {
    let live = true;
    const settle = (answer: Partial<Answer<Value>>) => {
      if (live) {
        setHeld({ client, key, ...UNANSWERED, ...answer });
      }
    };
    ask(client, key).then(
      (value) => settle({ value }),
      (error: unknown) => settle({ error: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      live = false;
    };
  }, [ask, client, key]);

  return held?.client === client && held.key === key ? held : UNANSWERED;
}
