import { intlLocale } from '@kromatv/i18n';
import { useLocale } from '@kromatv/ui';
import { useMemo } from 'react';

const CLOCK: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', second: '2-digit' };

/** The time of day a connection was made, to the second, in the reader's language. */
export function useFlowClock(): Intl.DateTimeFormat {
  const locale = useLocale();
  return useMemo(() => new Intl.DateTimeFormat(intlLocale(locale), CLOCK), [locale]);
}
