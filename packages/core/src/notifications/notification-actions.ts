import { ItemId, ShowId } from '@kromatv/client/media';
import type { Notification, NotificationAction } from '@kromatv/client/notifications';
import { currentLink, notificationLink } from './notification-link';

/** The film or the show a notification's Watch button plays. */
export type NotifiedTitle = { kind: 'movie'; id: ItemId } | { kind: 'show'; id: ShowId };

/** What a notification offers besides opening it: the title it `plays`, with
 *  the button's own words, and the `buttons` left to draw. */
export interface NotificationOffer {
  plays: { label: string; title: NotifiedTitle } | null;
  buttons: NotificationAction[];
}

const TITLE_PAGE = /^\/(movies|shows)\/([^/?#]+)$/;

function titleAt(href: string): NotifiedTitle | null {
  const [, shelf, id] = TITLE_PAGE.exec(currentLink(href)) ?? [];
  if (!id) {
    return null;
  }
  return shelf === 'shows'
    ? { kind: 'show', id: ShowId.parse(id) }
    : { kind: 'movie', id: ItemId.parse(id) };
}

function playOf(action: NotificationAction): NotificationOffer['plays'] {
  const title = action.verb === 'watch' ? titleAt(action.href) : null;
  return title && { label: action.label, title };
}

/** Whether a notification waits for the reader's own decision: one of its
 *  buttons does something on the server, and nobody pressed it yet. */
export function awaitsAnswer({ resolved, actions }: Notification): boolean {
  return !resolved && actions.some(({ kind }) => kind === 'api');
}

/** What to draw for a notification's buttons. A link button that opens what
 *  the row itself opens is left out, unless it is one answer among others. */
export function notificationOffer(row: Notification): NotificationOffer {
  if (awaitsAnswer(row)) {
    return { plays: null, buttons: row.actions };
  }
  const opens = notificationLink(row);
  const plays = row.actions.map(playOf).find((play) => play !== null) ?? null;
  const buttons = row.actions.filter(
    (action) => !(plays && playOf(action)) && currentLink(action.href) !== opens,
  );
  return { plays, buttons };
}
