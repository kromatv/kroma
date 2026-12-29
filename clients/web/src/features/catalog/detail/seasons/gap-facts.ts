import { datedDayLabel, formatRuntime, relativeAirDate, sentenceCase } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { SeasonGap } from '#web/shared/lib/catalog/title-seasons';

/** Who the words are for. */
export type Reader = Readonly<{ t: Translate; locale: string }>;

function airing({ t, locale }: Reader, airDate: string | null | undefined): string[] {
  if (!airDate) {
    return [t('requests.noDate')];
  }
  return [sentenceCase(relativeAirDate(airDate, locale), locale), datedDayLabel(airDate, locale)];
}

/** When a missing episode airs and how long it runs, as far as the provider
 * says. Empty for one it does not list. */
export function gapFacts(reader: Reader, listed: SeasonGap | null): string {
  if (!listed) {
    return '';
  }
  const minutes = 'runtimeMin' in listed ? (listed.runtimeMin ?? 0) : 0;
  const runtime = formatRuntime(reader.t, minutes * 60_000);
  return [...airing(reader, listed.airDate), ...(runtime ? [runtime] : [])].join(' · ');
}
