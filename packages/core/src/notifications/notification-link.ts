import type { Notification, NotificationSubject } from '@kromatv/client/notifications';

/**
 * Where each subject kind opens, as a route of the web app, by the kind alone.
 * A kind absent from here is a module's, and a `request` the reader did not
 * file is too: where a requested title ended up is a catalogue fact only the
 * server has, so those rows keep the `link` it computed.
 */
export const SUBJECT_ROUTES: Readonly<Record<string, (id: string) => string>> = {
  movie: (id) => `/movies/${id}`,
  episode: (id) => `/movies/${id}`,
  show: (id) => `/shows/${id}`,
  report: () => '/admin/reports',
  job: () => '/admin/jobs',
};

/** The route a notification's subject opens, or `undefined` when the row's
 *  `link` should win. A request opens the moderators' queue page only for the
 *  `request.submitted` they have to decide. */
export function subjectRoute(
  subject: NotificationSubject,
  event: Notification['event'] | undefined,
): string | undefined {
  if (subject.kind === 'request') {
    return event === 'request.submitted' ? `/admin/requests/${subject.id}` : undefined;
  }
  return SUBJECT_ROUTES[subject.kind]?.(subject.id);
}

const RENAMED_HEAD: Readonly<Record<string, string>> = {
  film: '/movies',
  films: '/movies',
  movie: '/movies',
  serie: '/shows',
  series: '/shows',
  show: '/shows',
  mylist: '/my-list',
  genre: '/genres',
  person: '/people',
};

const RENAMED_PATH: Readonly<Record<string, string>> = {
  '/admin/requests': '/admin/monitoring?tab=requests',
};

/** A link as the app names it now: one stored before a route was renamed comes
 *  back under its current name. */
export function currentLink(link: string): string {
  const whole = RENAMED_PATH[link];
  if (whole) {
    return whole;
  }
  const [, head, ...rest] = link.split('/');
  const moved = RENAMED_HEAD[String(head)];
  return moved ? [moved, ...rest].join('/') : link;
}

/** What {@link notificationLink} reads off a notification: a push carries no
 *  event and no actions of the inbox's shape, and is read all the same. */
export type NotificationPointer = Partial<
  Pick<Notification, 'subject' | 'event' | 'link' | 'actions'>
>;

/**
 * Where a notification points, as a route of the web app: the route of its
 * subject, else its own `link`, else its first `link`-kind action. A link the
 * server stored before a route was renamed comes back under its current name.
 * An `api` action (Approve, Deny) has no destination and is not offered, since
 * its notification links to the queue where the decision belongs.
 */
export function notificationLink(notification: NotificationPointer): string | undefined {
  const fromSubject =
    notification.subject && subjectRoute(notification.subject, notification.event);
  if (fromSubject) {
    return fromSubject;
  }
  const link = notification.link ?? notification.actions?.find((a) => a.kind === 'link')?.href;
  return link === undefined ? undefined : currentLink(link);
}
