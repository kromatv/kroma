import { apiErrorText } from '@kromatv/client';
import type { BulkMonitorResult, TitleRef } from '@kromatv/client/monitoring';
import type { Translate } from '@kromatv/i18n';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { AddSettings } from '#admin/features/monitoring/monitoring-add-options.component';
import {
  type MonitorCandidate,
  monitorCandidates,
  searchCandidates,
} from '#admin/features/monitoring/monitoring-model';

/** One key per title, whichever list offered it. */
export const candidateKey = (title: TitleRef) => `${title.kind}:${title.tmdbId}`;

interface LibraryAsk {
  enabled: boolean;
  monitored: readonly TitleRef[];
  needle: string;
}

/** The library's titles nothing follows yet, read while the library is the
 *  source shown, and those of them the search matches. */
export function useLibraryCandidates({ enabled, monitored, needle }: LibraryAsk) {
  const { client } = useAdminHost();
  const { data: library } = useQuery({
    queryKey: ['admin', 'monitoring', 'catalog'],
    queryFn: async () => {
      const [movies, shows] = await Promise.all([client.media.movieCards(), client.media.shows()]);
      return { movies, shows };
    },
    enabled,
    staleTime: 60_000,
  });
  const candidates = useMemo(
    () => (library ? monitorCandidates(library.movies, library.shows, monitored) : []),
    [library, monitored],
  );
  const matching = useMemo(() => searchCandidates(candidates, needle), [candidates, needle]);
  return { loading: library === undefined, offers: candidates.length > 0, matching };
}

function refusals(
  t: Translate,
  chosen: readonly MonitorCandidate[],
  failed: BulkMonitorResult['failed'],
): string[] {
  return failed.map((ref) =>
    t('monitoring.bulkFailedRow', {
      title: chosen.find((candidate) => candidateKey(candidate) === candidateKey(ref))?.title ?? '',
      reason: ref.error,
    }),
  );
}

interface MonitorEnd {
  onMonitored: () => void;
  onDone: (message: string) => void;
}

/** Follows the picked titles with the chosen settings, and keeps what the
 *  server refused, title by title. */
export function useMonitorTitles({ onMonitored, onDone }: MonitorEnd) {
  const t = useT();
  const { client } = useAdminHost();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState<string[]>([]);
  const reset = () => {
    setError(null);
    setRefused([]);
  };
  const monitor = (chosen: readonly MonitorCandidate[], settings: AddSettings) => {
    setBusy(true);
    reset();
    void client.monitoring
      .bulk(
        chosen.map(({ kind, tmdbId }) => ({ kind, tmdbId })),
        settings,
      )
      .then((result) => {
        onMonitored();
        setRefused(refusals(t, chosen, result.failed));
        onDone(t('monitoring.bulkDone', { count: result.monitored }));
      })
      .catch((cause: unknown) => setError(apiErrorText(cause, t('monitoring.actionFailed'))))
      .finally(() => setBusy(false));
  };
  return { busy, error, refused, reset, monitor };
}
