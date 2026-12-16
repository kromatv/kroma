import { intlLocale } from '@kromatv/i18n';
import { tmdbKindOf } from '@kromatv/client/discovery';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import type { DownloadProgressEvent, MediaRequest } from '@kromatv/client/requests';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Button, EmptyState, Icon, IconButton, Row, Text } from '@kromatv/ui/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { ViewProps } from 'react-native';
import { apiBase } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { requestStatusMeta, seasonsSummary } from '@kromatv/admin';
import { useKromaClient, useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { RequestCard, RequestCardSkeleton } from '#web/shared/ui/requests/request-card.component';
import { RequestStatusChip } from '#web/shared/ui/requests/request-status-chip.component';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** The reader's own requests, as the first tab of the requests page. */
export function MyRequestsList() {
  const eventClient = useKromaClient();
  const webRuntime = useWebRuntime();
  const t = useT();
  const { client } = useAuth();
  const queryClient = useQueryClient();
  const requestsQuery = webRuntime.queries.userQueries.myRequests();
  const { data: requests, isPending } = useQuery({
    ...requestsQuery,
    refetchInterval: 15000,
    select: (v) => v.requests,
  });
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const lastReloadRef = useRef(0);
  useEffect(() => {
    const ev = new KromaEvents<ServerEvent | DownloadProgressEvent>(apiBase(), {
      token: () => eventClient.sessionToken,
      refresh: () => eventClient.refreshSession(),
      onEvent: (e) => {
        if (e.type === 'request.updated') {
          const now = Date.now();
          if (now - lastReloadRef.current > 1200) {
            lastReloadRef.current = now;
            void queryClient.invalidateQueries({ queryKey: requestsQuery.queryKey });
          }
        } else if (e.type === 'download.progress' && e.requestId) {
          setProgress((p) => ({ ...p, [e.requestId as string]: e.progress }));
        }
      },
    });
    ev.connect();
    return () => ev.close();
  }, [queryClient, requestsQuery.queryKey, eventClient.sessionToken, eventClient]);

  const cancel = (req: MediaRequest) => {
    setBusyId(req.id);
    client.requests
      .delete(req.id)
      .then(() => queryClient.invalidateQueries({ queryKey: requestsQuery.queryKey }))
      .catch(() => undefined)
      .finally(() => setBusyId(null));
  };

  return (
    <>
      {isPending ? <RequestCardSkeleton rows={4} /> : null}

      {requests?.length === 0 ? (
        <EmptyState.Root icon="inbox">
          <EmptyState.Title>{t('requests.myEmpty')}</EmptyState.Title>
          <EmptyState.Actions>
            <Button size="sm" label={t('requests.myEmptyCta')} asChild>
              <RouteLink to="/search" search={{ q: '', type: 'all' }} />
            </Button>
          </EmptyState.Actions>
        </EmptyState.Root>
      ) : null}

      <Box gap={10}>
        {(requests ?? []).map((req) => (
          <RequestRow
            key={req.id}
            req={req}
            progress={progress[req.id]}
            busy={busyId === req.id}
            onCancel={() => cancel(req)}
          />
        ))}
      </Box>
    </>
  );
}

// The rest is what the focusable around it hands its host: the row's paint,
// its ref and its handlers all have to reach the anchor itself.
function RequestLink({
  req,
  children,
  ...link
}: Readonly<{ req: MediaRequest; children?: ReactNode } & ViewProps>) {
  if (req.status === 'available') {
    return (
      <RouteLink to="/search" search={{ q: '', type: 'all' }} {...link}>
        {children}
      </RouteLink>
    );
  }
  return (
    <RouteLink
      to="/discover/$type/$tmdbId"
      params={{ type: tmdbKindOf(req.kind), tmdbId: String(req.tmdbId) }}
      {...link}
    >
      {children}
    </RouteLink>
  );
}

function RequestRow({
  req,
  progress,
  busy,
  onCancel,
}: Readonly<{
  req: MediaRequest;
  progress?: number;
  busy: boolean;
  onCancel: () => void;
}>) {
  const t = useT();
  const locale = useLocale();
  const seasons = seasonsSummary(req.seasons);
  const today = new Date().toISOString().slice(0, 10);
  const upcomingKey = req.kind === 'show' ? 'requests.nextEpisodeDate' : 'requests.availableDate';
  const upcoming =
    req.nextAirDate && req.nextAirDate >= today
      ? t(upcomingKey, {
          date: new Date(`${req.nextAirDate}T00:00:00`).toLocaleDateString(intlLocale(locale)),
        })
      : null;

  // The status rides INSIDE the control: the whole row is the one press target,
  // so a chip parked beside it would leave two thirds of the card dead and ring
  // only the part it did not cover. It joins the label rather than being read
  // separately, which is what a row announcing "Mutiny, approved" wants.
  return (
    <RequestCard
      label={`${req.title} · ${t(requestStatusMeta(req.status).labelKey)}`}
      tmdbId={req.tmdbId}
      posterUrl={req.posterUrl}
      title={req.title}
      meta={
        <>
          <Text variant="meta" color="textDim" mt={2}>
            {[
              req.year ? String(req.year) : '',
              req.kind === 'show' ? (seasons ?? t('requests.allSeasons')) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {upcoming ? (
            <Row gap={4} mt={4}>
              <Icon name="calendar-clock" size={13} thickness={1.9} color="accent" />
              <Text variant="meta" color="accent">
                {upcoming}
              </Text>
            </Row>
          ) : null}
          {req.note ? (
            <Text variant="meta" color="dangerHover" mt={4}>
              {req.note}
            </Text>
          ) : null}
        </>
      }
      trailing={
        <RequestStatusChip status={req.status} progress={progress ?? req.progress ?? null} />
      }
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
      link={<RequestLink req={req} />}
    />
  );
}
