import { intlLocale } from '@kromatv/i18n';
import { useLocale } from '@kromatv/module-sdk';

const DAY = { day: 'numeric', month: 'long', year: 'numeric' } as const;

/** Writes the day a moment falls on where the reader is, from seconds. */
export function useDay(): (seconds: number) => string {
  const locale = useLocale();
  return (seconds) => new Date(seconds * 1000).toLocaleDateString(intlLocale(locale), DAY);
}
