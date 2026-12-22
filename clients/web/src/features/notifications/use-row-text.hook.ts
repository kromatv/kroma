import type { Notification } from '@kromatv/client/notifications';
import { notificationUpdatedAt, sentenceCase } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useFormat, useLocale, useT } from '@kromatv/ui';

const joined = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ');

function settledText({ resolved, resolvedBy }: Notification, t: Translate): string | null {
  if (!resolved) {
    return null;
  }
  return resolvedBy?.name
    ? t('notifications.resolvedBy', { user: resolvedBy.name })
    : t('notifications.resolved');
}

/** What a row says besides its title and body: when it last arrived, how many
 *  times and over how long, who settled it, and all of it as one spoken name. */
export function useRowText(one: Notification) {
  const t = useT();
  const locale = useLocale();
  const fmt = useFormat();
  const first = fmt.elapsed(one.createdAt);
  const last = fmt.elapsed(notificationUpdatedAt(one));
  const folded = one.count > 1;
  const repeat = folded ? t('notifications.repeatCount', { count: one.count }) : null;
  const span = folded && first !== last ? t('notifications.repeatSpan', { first, last }) : null;
  const meta = joined(settledText(one, t), span);
  return { repeat, meta, time: sentenceCase(last, locale), label: joined(one.title, repeat, meta) };
}
