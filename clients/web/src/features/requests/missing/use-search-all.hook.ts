import { useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

export type SearchAllState = 'idle' | 'busy' | 'started';

/** Has the server look for everything missing. A refusal leaves it ready to be tried again. */
export function useSearchAll() {
  const { client } = useAuth();
  const [state, setState] = useState<SearchAllState>('idle');
  const start = async () => {
    setState('busy');
    try {
      await client.requests.searchAllMissing();
      setState('started');
    } catch {
      setState('idle');
    }
  };
  return { state, start };
}
