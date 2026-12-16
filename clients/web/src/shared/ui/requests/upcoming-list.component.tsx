import { tmdbKindOf } from '@kromatv/client/discovery';
import {
  type DatedEntry,
  UpcomingAirDate,
  UpcomingEntryMeta,
  UpcomingMonths,
} from '@kromatv/admin';
import { episodeTag } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { RequestCard } from '#web/shared/ui/requests/request-card.component';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** What is due to land, grouped by month: the reader's requests, and for a
 *  library manager the titles the server follows too. */
export function UpcomingList() {
  const webRuntime = useWebRuntime();
  const { data } = useQuery({
    ...webRuntime.queries.userQueries.calendar(),
    refetchInterval: 60_000,
  });
  return <UpcomingMonths entries={data ?? null} Entry={CalendarRow} />;
}

function CalendarRow({ entry }: Readonly<{ entry: DatedEntry }>) {
  const t = useT();
  const tag = episodeTag(entry) || t('requests.movieLabel');
  return (
    <RequestCard
      label={`${entry.title} · ${tag}`}
      tmdbId={entry.tmdbId}
      posterUrl={entry.posterUrl}
      title={entry.title}
      meta={<UpcomingEntryMeta entry={entry} tag={tag} />}
      trailing={<UpcomingAirDate airDate={entry.airDate} />}
      link={
        <RouteLink
          to="/discover/$type/$tmdbId"
          params={{ type: tmdbKindOf(entry.kind), tmdbId: String(entry.tmdbId) }}
        />
      }
    />
  );
}
