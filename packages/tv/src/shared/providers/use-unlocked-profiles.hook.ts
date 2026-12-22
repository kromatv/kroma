import { normalizeServerUrl, type StoredSession } from '@kromatv/client/accounts';
import { useMemo, useRef } from 'react';

/** What names a profile on a television: the same person on two servers is two profiles. */
export type ProfileOnServer = Pick<StoredSession, 'serverUrl' | 'user'>;

export interface UnlockedProfiles {
  add: (profile: ProfileOnServer) => void;
  has: (profile: ProfileOnServer) => boolean;
  clear: () => void;
}

const keyOf = ({ serverUrl, user }: ProfileOnServer) =>
  `${normalizeServerUrl(serverUrl)}|${user.id}`;

/** The profiles opened since the television last went back to the picker, with the
 * one it started on. */
export function useUnlockedProfiles(started: ProfileOnServer | null): UnlockedProfiles {
  const keys = useRef(new Set(started ? [keyOf(started)] : []));
  return useMemo(
    () => ({
      add: (profile) => keys.current.add(keyOf(profile)),
      has: (profile) => keys.current.has(keyOf(profile)),
      clear: () => keys.current.clear(),
    }),
    [],
  );
}
