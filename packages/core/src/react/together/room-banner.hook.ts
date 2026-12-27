import type { UserId } from '@kromatv/client/accounts';
import type { Watcher } from '@kromatv/client/together';
import type { RoomPresence, RoomSessionState } from '../../together';
import type { MessageKey } from '@kromatv/i18n';
import { useEffect, useState } from 'react';
import { CHANGE_SAID, LEFT_OUT_SAID } from './room-change-said';

const SHOWN_MS = 3000;
const LEFT_OUT_SHOWN_MS = 6000;

/** What a banner says, who it names, and where the room stood once they
 * changed it. */
export interface RoomBannerShown {
  said: MessageKey;
  by: Watcher;
  positionMs: number;
}

type Banner = RoomBannerShown | null | undefined;

function movedBanner({ room }: RoomSessionState, viewer: UserId | null): Banner {
  const by = room.members.find(({ userId }) => userId === viewer);
  return by && { said: LEFT_OUT_SAID.elsewhere, by, positionMs: room.anchor.positionMs };
}

function bannerOf(state: RoomSessionState, viewer: UserId | null): Banner {
  const { room, change, leftOut } = state;
  if (leftOut === 'elsewhere') {
    return movedBanner(state, viewer);
  }
  if (!change || change.by.userId === viewer) {
    return null;
  }
  const said = leftOut ? LEFT_OUT_SAID[leftOut] : CHANGE_SAID[change.kind];
  return said ? { said, by: change.by, positionMs: room.anchor.positionMs } : null;
}

const shownMs = ({ leftOut }: RoomSessionState) => (leftOut ? LEFT_OUT_SHOWN_MS : SHOWN_MS);

/** The banner for the change `session` last heard from someone other than
 * `viewer`, for about three seconds: a newer one takes its place and starts
 * the time again. Once the room went on without `viewer` here, it says why, for
 * twice as long. Null while there is none to show. */
export function useRoomBanner(
  session: RoomPresence | null,
  viewer: UserId | null,
): RoomBannerShown | null {
  const [shown, setShown] = useState<RoomBannerShown | null>(null);
  useEffect(() => {
    if (!session) {
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = session.subscribe(() => {
      const state = session.snapshot();
      const next = bannerOf(state, viewer);
      if (next) {
        clearTimeout(timer);
        setShown(next);
        timer = setTimeout(() => setShown(null), shownMs(state));
      }
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [session, viewer]);
  return shown;
}
