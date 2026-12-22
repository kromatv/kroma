import { RequestStatusChip, requestStatusMeta, seasonsSummary } from '@kromatv/admin';
import type { MediaRequest } from '@kromatv/client/requests';
import { useLocale, useT } from '@kromatv/ui';
import { Icon, IconButton, Row, Text } from '@kromatv/ui/kit';
import { discoverLink } from '#web/features/requests/discover-link';
import { upcomingDate } from '#web/features/requests/mine/upcoming-date';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';
import { RequestCard } from '#web/shared/ui/requests/request-card.component';

function linkOf(req: MediaRequest) {
  if (req.status === 'available') {
    return <RouteLink to="/search" search={{ q: '', type: 'all' }} />;
  }
  return discoverLink(req);
}

function DueDate({ kind, nextAirDate }: Readonly<Pick<MediaRequest, 'kind' | 'nextAirDate'>>) {
  const t = useT();
  const locale = useLocale();
  const date = upcomingDate(nextAirDate, locale);
  if (!date) {
    return null;
  }
  return (
    <Row gap={4} mt={4}>
      <Icon name="calendar-clock" size={13} thickness={1.9} color="accent" />
      <Text variant="meta" color="accent">
        {t(kind === 'show' ? 'requests.nextEpisodeDate' : 'requests.availableDate', { date })}
      </Text>
    </Row>
  );
}

function RequestMeta({ req }: Readonly<{ req: MediaRequest }>) {
  const t = useT();
  const seasons =
    req.kind === 'show' ? (seasonsSummary(req.seasons) ?? t('requests.allSeasons')) : null;
  return (
    <>
      <Text variant="meta" color="textDim" mt={2}>
        {[req.year, seasons].filter(Boolean).join(' · ')}
      </Text>
      <DueDate kind={req.kind} nextAirDate={req.nextAirDate} />
      {req.note ? (
        <Text variant="meta" color="dangerHover" mt={4}>
          {req.note}
        </Text>
      ) : null}
    </>
  );
}

interface RequestRowProps {
  req: MediaRequest;
  progress: number | undefined;
  busy: boolean;
  onCancel: () => void;
}

/** One request of the reader's, which they can cancel until it is reviewed. */
export function RequestRow({ req, progress, busy, onCancel }: Readonly<RequestRowProps>) {
  const t = useT();
  return (
    <RequestCard
      label={`${req.title} · ${t(requestStatusMeta(req.status).labelKey)}`}
      tmdbId={req.tmdbId}
      posterUrl={req.posterUrl}
      title={req.title}
      meta={<RequestMeta req={req} />}
      trailing={<RequestStatusChip status={req.status} progress={progress ?? req.progress} />}
      aside={
        req.status === 'pending' ? (
          <IconButton
            control="sm"
            icon="x"
            label={t('requests.cancel')}
            onPress={onCancel}
            disabled={busy}
          />
        ) : null
      }
      link={linkOf(req)}
    />
  );
}
