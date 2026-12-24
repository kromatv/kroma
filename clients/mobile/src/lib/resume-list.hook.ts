import { useQuery } from '@tanstack/react-query';
import { useClient } from '#mobile/lib/session';

const RESUME_STALE_MS = 30_000;

/** The titles the signed-in profile can go on with, newest first. */
export function useResumeList() {
  const client = useClient();
  return useQuery({ ...client.query.playback.continueWatching(), staleTime: RESUME_STALE_MS });
}
