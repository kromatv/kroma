import { useFormat } from '@kromatv/ui';
import { useSyncExternalStore } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { type Forecast, forecastOf } from '#mobile/lib/downloads/pace/forecast';
import { sourceBytes } from '#mobile/lib/downloads/smaller/picture';
import { useT } from '#mobile/lib/i18n';
import { type Telling, type Transfer, transfersOf } from './transfers';

interface UnderWay extends Forecast {
  transfers: Transfer[];
  telling: Telling;
}

/** The downloads that have not finished, when each of them and all of them are
 *  here, and what that is told with. */
export function useUnderWay(): UnderWay {
  const t = useT();
  const { bytes } = useFormat();
  const downloads = useDownloads();
  const { downloading, smaller, pace: meter } = downloads;
  const pace = useSyncExternalStore(meter.subscribe, meter.read, meter.read);
  const transfers = transfersOf(downloads);
  const rate = downloading.length > 0 ? pace.rate : 0;
  const loads = transfers.map(({ item }) => ({
    id: item.id,
    size: smaller.has(item.id) ? null : sourceBytes(item),
  }));
  return {
    transfers,
    telling: { t, bytes, rate },
    ...forecastOf(loads, { ...pace, rate }),
  };
}
