import type { KromaClient } from '@kromatv/client';
import { createContext, useContext, useEffect, useState } from 'react';
import type { EventTap } from '#tv/shared/events/event-tap';
import { createUrgentNotices, type UrgentNotices } from '#tv/shared/notifications/urgent-notices';
import type { DeepLink } from '#tv/shared/preview/types';

const UrgentNoticesContext = createContext<UrgentNotices | null>(null);

/** Hands the notices {@link useUrgentNoticeFeed} keeps to the prompt on screen. */
export const UrgentNoticesProvider = UrgentNoticesContext.Provider;

/** The notices the app root keeps, or null outside one. */
export function useUrgentNotices(): UrgentNotices | null {
  return useContext(UrgentNoticesContext);
}

/** Feeds urgent notifications from the socket `tap` holds while `client` is
 *  signed in; a title link a press answers opens through `open`. */
export function useUrgentNoticeFeed(
  tap: EventTap,
  client: KromaClient | null,
  open: (link: DeepLink) => void,
): UrgentNotices {
  const [notices] = useState(() => createUrgentNotices());
  useEffect(() => {
    if (!client) {
      return undefined;
    }
    return notices.attach({
      tap,
      inbox: async () => (await client.notifications.list()).notifications,
      press: (id, action) => client.notifications.press(id, action),
      open,
    });
  }, [notices, tap, client, open]);
  return notices;
}
