import type { Notification, NotificationId, PressAnswer } from '@kromatv/client/notifications';
import { Listeners } from '@kromatv/core';
import type { EventTap } from '#tv/shared/events/event-tap';
import type { DeepLink } from '#tv/shared/preview/types';

/** What the notices are fed from while a server is signed in to: the event
 *  socket, the reader's inbox, the press route, and where a title link opens. */
export interface UrgentSources {
  tap: EventTap;
  inbox: () => Promise<readonly Notification[]>;
  press: (id: NotificationId, action: string) => Promise<PressAnswer>;
  open: (link: DeepLink) => void;
}

/** The urgent notification this television puts in front of the room, one at
 *  a time, for as long as it still asks something. */
export interface UrgentNotices {
  subscribe: (listener: () => void) => () => void;
  current: () => Notification | null;
  /** Puts the one on screen away without answering it. */
  dismiss: () => void;
  /** Presses a button of the one on screen and puts it away; a link the
   *  television can show opens. Rejects with the server's refusal. */
  press: (action: string) => Promise<void>;
  /** Listens to `sources` until the returned function is called. */
  attach: (sources: UrgentSources) => () => void;
}

/** Whether a row interrupts a television: sent as urgent, still open, with a
 *  button to press, and not past its expiry. */
export function isUrgent(row: Notification, now: number): boolean {
  const open = !row.resolved && row.actions.length > 0;
  return open && row.interruption === 'time_sensitive' && (row.expiresAt ?? Infinity) > now;
}

/** The title a link of the web's address space names, for a television that
 *  opens titles and nothing else by address. */
export function titleLinkOf(href: string): DeepLink | null {
  const match = /^\/(movies|shows)\/([^/?#]+)/.exec(href);
  if (!match?.[2]) {
    return null;
  }
  return { type: match[1] === 'shows' ? 'show' : 'movie', id: match[2] };
}

const LONGEST_WAIT = 2 ** 31 - 1;

class Board implements UrgentNotices {
  private readonly listeners = new Listeners();
  private fed: UrgentSources | null = null;
  private shown: Notification | null = null;
  private expiry: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly now: () => number) {}

  subscribe = this.listeners.add;

  current = (): Notification | null => this.shown;

  dismiss = (): void => this.show(null);

  press = async (action: string): Promise<void> => {
    const row = this.shown;
    const fed = this.fed;
    if (!row || !fed) {
      return;
    }
    const answer = await fed.press(row.id, action).finally(() => this.show(null));
    const link = answer.href ? titleLinkOf(answer.href) : null;
    if (link) {
      fed.open(link);
    }
  };

  attach = (sources: UrgentSources): (() => void) => {
    this.fed = sources;
    const stop = sources.tap.listen({
      onOpen: () => undefined,
      onEvent: (event) => {
        if (event.type === 'notification.created') {
          void this.created(sources, event.id);
        } else if (event.type === 'notification.updated') {
          void this.updated(sources, event.id);
        }
      },
    });
    return () => {
      stop();
      this.fed = null;
      this.show(null);
    };
  };

  private show(next: Notification | null): void {
    clearTimeout(this.expiry);
    this.shown = next;
    if (next?.expiresAt !== undefined) {
      const wait = Math.min(next.expiresAt - this.now(), LONGEST_WAIT);
      this.expiry = setTimeout(() => this.show(null), wait);
    }
    this.listeners.notify();
  }

  private async read(sources: UrgentSources, id: NotificationId): Promise<Notification | null> {
    const row = (await sources.inbox().catch(() => [])).find((one) => one.id === id);
    return row && isUrgent(row, this.now()) ? row : null;
  }

  private async created(sources: UrgentSources, id: NotificationId): Promise<void> {
    const row = await this.read(sources, id);
    if (row && this.fed === sources) {
      this.show(row);
    }
  }

  private async updated(sources: UrgentSources, id: NotificationId): Promise<void> {
    if (this.shown?.id !== id) {
      return;
    }
    const row = await this.read(sources, id);
    if (this.shown?.id === id) {
      this.show(row);
    }
  }
}

/** A new urgent row takes the screen; a row changed elsewhere is read again
 *  and leaves once it asks nothing, and so does one whose expiry passes. */
export function createUrgentNotices(now: () => number = Date.now): UrgentNotices {
  return new Board(now);
}
