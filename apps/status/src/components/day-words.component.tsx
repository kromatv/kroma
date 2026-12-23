import { DAYS } from '#status/lib/days';
import { useLanguage } from '#status/lib/language.context';

export interface DayWordsProps {
  /** How the day the reader points at was, or null while they point at none. */
  chosen: string | null;
  summary: string;
}

/** What stands under the days: where they start and end, and between the two what they say. */
export function DayWords({ chosen, summary }: Readonly<DayWordsProps>) {
  const { t } = useLanguage();
  const look = chosen === null ? '' : 'font-semibold text-text';
  return (
    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-sm text-muted">
      <span>{t('days_ago', { days: String(DAYS) })}</span>
      <span className={`max-sm:order-last max-sm:w-full ${look}`}>{chosen ?? summary}</span>
      <span>{t('today')}</span>
    </div>
  );
}
