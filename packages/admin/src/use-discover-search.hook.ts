import { apiErrorText, type KromaClient } from '@kromatv/client';
import type { DiscoverEntry, DiscoverType } from '@kromatv/client/discovery';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useEffect, useState } from 'react';

const DEBOUNCE_MS = 350;
const MIN_CHARS = 2;

interface Answer {
  key: string | null;
  results: DiscoverEntry[] | null;
  error: string | null;
}

const IDLE: Answer = { key: null, results: null, error: null };

interface Asked {
  query: string;
  scope: DiscoverType;
  failed: string;
}

interface DiscoverAsk {
  needle: string;
  scope?: DiscoverType;
  enabled: boolean;
  failed: MessageKey;
}

/** What a TMDB search holds now: the last answer, whether a newer one is on
 *  its way, and whether the input is still too short to ask. */
export interface DiscoverSearch {
  results: DiscoverEntry[] | null;
  busy: boolean;
  error: string | null;
  short: boolean;
}

const keyOf = (scope: DiscoverType, query: string) => `${scope}:${query}`;

function ask(client: KromaClient, { query, scope, failed }: Asked): Promise<Answer> {
  const key = keyOf(scope, query);
  return client.discovery.search(query, { type: scope }).then(
    (found): Answer => ({ key, results: found.results, error: null }),
    (cause: unknown): Answer => ({ key, results: null, error: apiErrorText(cause, failed) }),
  );
}

interface Asking extends Asked {
  active: boolean;
}

function useAnswer({ active, query, scope, failed }: Asking): Answer {
  const { client } = useAdminHost();
  const [answer, setAnswer] = useState<Answer>(IDLE);
  if (!active && answer !== IDLE) {
    setAnswer(IDLE);
  }
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    let live = true;
    const at = setTimeout(() => {
      void ask(client, { query, scope, failed }).then((next) => {
        if (live) {
          setAnswer(next);
        }
      });
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(at);
    };
  }, [client, query, scope, active, failed]);
  return answer;
}

/** TMDB's titles for what the person types, asked once they pause and kept
 *  only while they answer the latest input, so an early, shorter query never
 *  lands last. */
export function useDiscoverSearch({
  needle,
  scope = 'all',
  enabled,
  failed,
}: DiscoverAsk): DiscoverSearch {
  const t = useT();
  const query = needle.trim();
  const short = query.length < MIN_CHARS;
  const active = enabled && !short;
  const answer = useAnswer({ active, query, scope, failed: t(failed) });
  const busy = active && answer.key !== keyOf(scope, query);
  return { results: answer.results, busy, error: answer.error, short };
}
