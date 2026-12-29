import { type SeenShare, seenShare } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useSignedInClient } from '#app/shared/platform/app-platform';

const STALE_MS = 30_000;

/** How much of each episode the viewer has seen, from 0 to 1. */
export function useSeenShares(): SeenShare {
  const { playback } = useSignedInClient().query;
  const progress = useQuery({ ...playback.progress(), staleTime: STALE_MS });
  const watched = useQuery({ ...playback.watched(), staleTime: STALE_MS });
  return seenShare(progress.data ?? [], watched.data ?? []);
}
