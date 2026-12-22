import { intlLocale } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/ui';
import { useState } from 'react';
import { daysLeft } from '#web/features/accounts/invite/days-left';

/** When an invitation lapses, in words, and how many days it has left. */
export function useExpiry(expiresAt: number) {
  const t = useT();
  const locale = useLocale();
  const [now] = useState(() => Date.now());
  const date = new Date(expiresAt * 1000).toLocaleDateString(intlLocale(locale));
  return { on: t('admin.expiresOn', { date }), left: daysLeft(expiresAt, now) };
}
