import type { MonitorBody, MonitoredSummary, SearchNow } from '@kromatv/client/monitoring';
import type { RequestKind } from '@kromatv/client/requests';
import { episodeTag } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import type { MonitoringNoticeState } from '#admin/features/monitoring/monitoring-notice.component';
import { useSeasonName } from '#admin/features/monitoring/use-season-name.hook';
import {
  type EpisodeUnit,
  useEpisodeMonitoring,
  useMonitoredTitles,
  useMonitoringRefresh,
  useTitleLedger,
} from '#admin/shared/monitoring/use-monitoring';

type Say = MonitoringNoticeState['say'];

const REFUSED: Readonly<Record<string, MessageKey>> = {
  busy: 'monitoring.searchBusy',
  noIndexer: 'monitoring.searchNoIndexer',
  vpnClosed: 'monitoring.searchVpnClosed',
  noModule: 'monitoring.searchNoModule',
};

function searchSaid(t: Translate, search: SearchNow | null): string {
  if (!search) {
    return t('monitoring.searchStarted');
  }
  if (!search.started) {
    return t(REFUSED[search.reason ?? ''] ?? 'monitoring.searchRefused');
  }
  if (search.units > 0) {
    return t('monitoring.searchStartedCount', { count: search.units });
  }
  return t('monitoring.searchStarted');
}

interface TitleAsk {
  kind: RequestKind;
  tmdbId: number;
}

const rowOf = (rows: readonly MonitoredSummary[], { kind, tmdbId }: TitleAsk) =>
  rows.find((row) => row.kind === kind && row.tmdbId === tmdbId) ?? null;

/** The title's ledger, its follow summary when something follows it, the name
 *  either of them gives it, and why one could not be read. */
export function useDetailTitle({ kind, tmdbId }: TitleAsk) {
  const titles = useMonitoredTitles();
  const ledger = useTitleLedger(kind, tmdbId);
  const monitored = rowOf(titles.data ?? [], { kind, tmdbId });
  const title = monitored?.title ?? ledger.data?.title ?? '';
  return {
    ledger,
    monitored,
    title,
    loading: ledger.isPending || titles.loading,
    failure: ledger.error ?? titles.error,
  };
}

interface ActionAsk extends TitleAsk {
  title: string;
  followed: boolean;
  say: Say;
}

/** Following, unfollowing and searching the title, each said once done. */
function useAct(say: Say) {
  const t = useT();
  const { busy, run } = useAsyncAction();
  const refresh = useMonitoringRefresh();
  const act = <T>(call: () => Promise<T>, said: (result: T) => string) => {
    void run(() =>
      call().then(
        async (result) => {
          say(said(result));
          await refresh();
        },
        () => say(t('monitoring.actionFailed')),
      ),
    );
  };
  return { busy, act };
}

export function useDetailActions({ kind, tmdbId, title, followed, say }: ActionAsk) {
  const t = useT();
  const { client } = useAdminHost();
  const { busy, act } = useAct(say);
  const saved = followed ? 'monitoring.toastUpdated' : 'monitoring.toastFollowed';
  return {
    busy,
    search: () =>
      act(
        () => client.monitoring.monitor(kind, tmdbId, { searchNow: true }),
        (result) => searchSaid(t, result.search ?? null),
      ),
    monitor: (body: MonitorBody) =>
      act(
        () => client.monitoring.monitor(kind, tmdbId, body),
        () => t(saved, { title }),
      ),
    unmonitor: () =>
      act(
        () => client.monitoring.unmonitor(kind, tmdbId),
        () => t('monitoring.toastUnfollowed', { title }),
      ),
  };
}

interface UnitSaid {
  unit: EpisodeUnit;
  following: boolean;
}

function useUnitSaid(): (said: UnitSaid) => string {
  const t = useT();
  const seasonName = useSeasonName();
  return ({ unit, following }) => {
    if (unit.episode === undefined) {
      const key = following ? 'monitoring.toastSeasonOn' : 'monitoring.toastSeasonOff';
      return t(key, { name: seasonName(unit.season) });
    }
    const key = following ? 'monitoring.toastEpisodeOn' : 'monitoring.toastEpisodeOff';
    return t(key, { tag: episodeTag({ season: unit.season, episode: unit.episode }) });
  };
}

/** Following one season or episode of the show, said with a way back. */
export function useEpisodeSaid({ tmdbId, say }: { tmdbId: number; say: Say }) {
  const t = useT();
  const unitSaid = useUnitSaid();
  return useEpisodeMonitoring({
    tmdbId,
    onSaved: (unit, following, undo) => say(unitSaid({ unit, following }), undo),
    onFailed: () => say(t('monitoring.actionFailed')),
  });
}
