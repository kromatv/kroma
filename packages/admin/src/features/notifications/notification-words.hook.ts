import type { Notification } from '@kromatv/client/notifications';
import { notificationUpdatedAt, notificationWords, sentenceCase } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/ui';

/** How long ago a moment was, in words. A shell brings its own: Hermes has no
 *  `Intl.RelativeTimeFormat`. */
export type Elapsed = (at: number) => string;

const unbroken = (words: string) => words.replaceAll(' ', '\u00a0');

const joined = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ');

function settledBy({ resolved, resolvedBy }: Notification, t: Translate): string | null {
  if (!resolved) {
    return null;
  }
  return resolvedBy?.name
    ? t('notifications.resolvedBy', { user: resolvedBy.name })
    : t('notifications.resolved');
}

/** Everything a row says: its news, what explains it, one quiet line with what
 *  kind of news it is and when it last came, one more once somebody settled it
 *  or it repeated for a while, and all of it as one spoken name. */
export function useNotificationWords(row: Notification, elapsed: Elapsed) {
  const t = useT();
  const locale = useLocale();
  const { kind, news, detail } = notificationWords(row);
  const [first, last] = [elapsed(row.createdAt), elapsed(notificationUpdatedAt(row))];
  const repeated = row.count > 1;
  const repeat = repeated ? t('notifications.repeatCount', { count: row.count }) : null;
  const span = repeated && first !== last ? t('notifications.repeatSpan', { first, last }) : null;
  const about = sentenceCase(joined(kind, unbroken(last), repeat && unbroken(repeat)), locale);
  const note = joined(settledBy(row, t), span) || null;
  const unread = row.read ? null : t('notifications.unread');
  const spoken = joined(
    news,
    detail,
    sentenceCase(joined(kind, last, repeat), locale),
    note,
    unread,
  );
  return { news, detail, about, note, spoken };
}
