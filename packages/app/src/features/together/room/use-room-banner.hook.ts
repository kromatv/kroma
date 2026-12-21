import type { UserId } from '@kromatv/client/accounts';
import type { RoomChange, Watcher } from '@kromatv/client/together';
import type { RoomSession, RoomSessionState } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useEffect, useState } from 'react';

const SHOWN_MS = 3000;

const SAID: Record<RoomChange['kind'], MessageKey | null> = {
  play: 'together.didPlay',
  pause: 'together.didPause',
  seek: 'together.didSeek',
  join: 'together.didJoin',
  leave: 'together.didLeave',
  stall: 'together.waitingFor',
  catchUp: 'together.willCatchUp',
  other: null,
};

/** What a banner says, who it names, and where the room stood once they
 * changed it. */
export interface RoomBannerShown {
  said: MessageKey;
  by: Watcher;
  positionMs: number;
}

function bannerOf({ room, change }: RoomSessionState, viewer: UserId | null) {
  if (!change || change.by.userId === viewer) {
    return null;
  }
  const said = SAID[change.kind];
  return said ? { said, by: change.by, positionMs: room.anchor.positionMs } : null;
}

/** The banner for the change `session` last heard from someone other than
 * `viewer`, for about three seconds: a newer one takes its place and starts
 * the time again. Null while there is none to show. */
export function useRoomBanner(
  session: RoomSession | null,
  viewer: UserId | null,
): RoomBannerShown | null {
  const [shown, setShown] = useState<RoomBannerShown | null>(null);
  useEffect(() => {
    if (!session) {
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = session.subscribe(() => {
      const next = bannerOf(session.snapshot(), viewer);
      if (next) {
        clearTimeout(timer);
        setShown(next);
        timer = setTimeout(() => setShown(null), SHOWN_MS);
      }
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [session, viewer]);
  return shown;
}
