import type { FetchStatus } from '@tanstack/react-query';
import { isUnreachable } from './reach';

/** A read a screen waits on, as a `useQuery` result carries it. */
export interface Lookup {
  data: unknown;
  isError: boolean;
  error: unknown;
  fetchStatus: FetchStatus;
  refetch(): Promise<unknown>;
}

/** Why a screen has nothing to draw yet: the phone kept nothing for it and the
 *  server is out of reach (`unkept`), the server failed (`failed`), or the
 *  answer is on its way (`waiting`). */
export type NoAnswer = 'unkept' | 'failed' | 'waiting';

const unanswered = ({ error, fetchStatus }: Lookup) =>
  fetchStatus === 'paused' || isUnreachable(error);

/** What a screen still missing one of `lookups` shows, with `server` saying
 *  whether the server answers. A read that waits for the server, or that nothing
 *  answered, counts as out of reach before it counts as failed. */
export function noAnswerOf(
  lookups: readonly Lookup[],
  server: Readonly<{ reachable: boolean }>,
): NoAnswer {
  const missing = lookups.filter((lookup) => lookup.data === undefined);
  if (!server.reachable || missing.some(unanswered)) {
    return 'unkept';
  }
  return missing.some((lookup) => lookup.isError) ? 'failed' : 'waiting';
}
