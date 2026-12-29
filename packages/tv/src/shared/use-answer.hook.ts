import type { KromaClient } from '@kromatv/client';
import { startTransition, useEffect, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';
import { whenAnswered } from '@kromatv/core/react';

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
    const settle = (answer: Partial<Answer<Value>>) =>
      startTransition(() => setHeld({ client, key, ...UNANSWERED, ...answer }));
    return whenAnswered(
      ask(client, key),
      (value) => settle({ value }),
      (error) => settle({ error: error instanceof Error ? error.message : String(error) }),
    );
  }, [ask, client, key]);

  return held?.client === client && held.key === key ? held : UNANSWERED;
}
