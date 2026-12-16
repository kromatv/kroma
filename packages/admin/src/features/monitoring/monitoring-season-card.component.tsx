import type { LedgerSeason } from '@kromatv/client/requests';
import { datedDayLabel, resolveImageUrl, sizedImageUrl } from '@kromatv/core';
import { ModuleSlot, useAdminHost } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Callout,
  Divider,
  Focusable,
  Icon,
  Img,
  Progress,
  Row,
  Spinner,
  Surface,
  styles,
  Text,
  useBreakpoint,
  useConfirm,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { EpisodeTable } from '#admin/features/monitoring/monitoring-episodes.component';
import { FollowToggle } from '#admin/features/monitoring/monitoring-follow-toggle.component';
import { seasonFollow } from '#admin/features/monitoring/monitoring-model';
import { type EpisodeUnit, useSeasonLedger } from '#admin/shared/monitoring/use-monitoring';
import { useSeasonName } from '#admin/features/monitoring/use-season-name.hook';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const POSTER_W = 36;
const POSTER_H = 54;
const THUMB_COLUMN = 96;
const FOLLOW_COLUMN = 60;
const ROW_PX = 14;

const sDefinition = styles({
  header: { row: true, align: 'center', gap: 12, flex: true, minW: 0, py: 12 },
});

/** What a season card draws and the follow switches it reports to. */
export interface SeasonCardProps {
  tmdbId: number;
  title: string;
  poster: string | null;
  season: LedgerSeason;
  today: string;
  followed: boolean;
  isSaving: (unit: EpisodeUnit) => boolean;
  defaultOpen: boolean;
  onToggle: (unit: EpisodeUnit, monitored: boolean) => void;
}

type SeasonLedger = ReturnType<typeof useSeasonLedger>;

function useSeasonSwitch({
  name,
  season,
  onToggle,
}: Pick<SeasonCardProps, 'onToggle'> & { name: string; season: number }): (
  monitored: boolean,
) => void {
  const t = useT();
  const confirm = useConfirm();
  const askOff = () =>
    confirm({
      title: t('monitoring.seasonOff', { name }),
      message: t('monitoring.seasonOffHint'),
      confirmLabel: t('monitoring.unfollow'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
  return (monitored) => {
    const allowed = monitored ? Promise.resolve(true) : askOff();
    void allowed.then((ok) => {
      if (ok) {
        onToggle({ season }, monitored);
      }
    });
  };
}

function SeasonFollow({ season, title, followed, isSaving, onToggle }: Readonly<SeasonCardProps>) {
  const t = useT();
  const name = useSeasonName()(season.season);
  const switchSeason = useSeasonSwitch({ name, season: season.season, onToggle });
  return (
    <Box w={FOLLOW_COLUMN} shrink={0}>
      <FollowToggle
        state={seasonFollow(season)}
        name={`${name} · ${title}`}
        busy={isSaving({ season: season.season })}
        disabled={!followed}
        reason={followed ? undefined : t('monitoring.seasonsLocked')}
        onToggle={switchSeason}
      />
    </Box>
  );
}

function SeasonThumb({ url }: Readonly<{ url: string | null }>) {
  const { apiBase } = useAdminHost();
  return (
    <Box w={THUMB_COLUMN} shrink={0} align="center">
      <Box w={POSTER_W} h={POSTER_H} radius="xs" overflow="hidden" bg="tint/6">
        <Img src={resolveImageUrl(apiBase, sizedImageUrl(url, 185))} fit="cover" fill />
      </Box>
    </Box>
  );
}

interface HeaderProps extends SeasonCardProps {
  open: boolean;
  onOpen: () => void;
}

function SeasonHeader({ open, onOpen, ...card }: Readonly<HeaderProps>) {
  const s = useStyles(sDefinition);
  const name = useSeasonName()(card.season.season);
  const narrow = useBreakpoint() === 'base';
  return (
    <Row minW={0} align="center" px={ROW_PX}>
      <SeasonFollow {...card} />
      <Focusable expanded={open} onPress={onOpen} label={name} style={s.header}>
        {narrow ? null : <SeasonThumb url={card.season.posterUrl ?? card.poster} />}
        <Box flex minW={0}>
          <Text variant="label" lines={1}>
            {name}
          </Text>
          <SeasonMeta season={card.season} />
        </Box>
        <SeasonProgress season={card.season} />
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="textMuted" />
      </Focusable>
      <SeasonSearch {...card} />
    </Row>
  );
}

function SeasonSearch({ tmdbId, title, season }: Readonly<SeasonCardProps>) {
  return (
    <Box ps={8}>
      <ModuleSlot
        name="monitoring.search"
        kind="show"
        tmdbId={tmdbId}
        title={title}
        season={season.season}
        episode={null}
        compact
      />
    </Box>
  );
}

function SeasonFailed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const t = useT();
  return (
    <Box p={14}>
      <Callout.Root tone="danger" icon="alert-triangle">
        <Callout.Title>{t('monitoring.seasonFailed')}</Callout.Title>
        <Callout.Actions>
          <Button
            variant="glass"
            size="sm"
            icon="refresh"
            label={t('error.retry')}
            onPress={onRetry}
          />
        </Callout.Actions>
      </Callout.Root>
    </Box>
  );
}

function NotListedYet() {
  return (
    <Box px={ROW_PX} py={18}>
      <EmptyNote icon="calendar-time" title="monitoring.seasonNotListed" />
    </Box>
  );
}

function SeasonBody({
  ledger,
  onToggle,
  ...card
}: Readonly<SeasonCardProps & { ledger: SeasonLedger }>) {
  const episodes = ledger.data?.episodes ?? [];
  return (
    <>
      <Divider spacing={0} />
      {ledger.isPending ? (
        <Row center py={18}>
          <Spinner size={18} />
        </Row>
      ) : null}
      {ledger.isError ? <SeasonFailed onRetry={() => void ledger.refetch()} /> : null}
      {ledger.data && episodes.length === 0 ? <NotListedYet /> : null}
      {episodes.length > 0 ? (
        <Box px={ROW_PX} pb={6}>
          <EpisodeTable
            {...card}
            episodes={episodes}
            onToggle={(episode, monitored) =>
              onToggle({ season: episode.season, episode: episode.episode }, monitored)
            }
          />
        </Box>
      ) : null}
    </>
  );
}

export function SeasonCard(props: Readonly<SeasonCardProps>) {
  const [open, setOpen] = useState(props.defaultOpen);
  const ledger = useSeasonLedger(props.tmdbId, props.season.season, open);
  return (
    <Surface members radius="xl" border="border">
      <SeasonHeader {...props} open={open} onOpen={() => setOpen((on) => !on)} />
      {open ? <SeasonBody {...props} ledger={ledger} /> : null}
    </Surface>
  );
}

function SeasonAnnounced({ season }: Readonly<{ season: LedgerSeason }>) {
  const t = useT();
  const locale = useLocale();
  const premiere = season.airDate
    ? t('monitoring.seasonPremiere', { date: datedDayLabel(season.airDate, locale) })
    : t('monitoring.seasonDateUnknown');
  return (
    <Text variant="meta" color="textDim" mt={2}>
      {`${t('monitoring.seasonAnnounced')} · ${premiere}`}
    </Text>
  );
}

function useSeasonFacts(season: LedgerSeason): string {
  const t = useT();
  const narrow = useBreakpoint() === 'base';
  const held = narrow && season.requested > 0;
  return [
    season.airDate ? season.airDate.slice(0, 4) : null,
    t('content.episodeCount', { count: season.episodeCount }),
    held
      ? t('monitoring.seasonHeld', {
          onDisk: Math.min(season.onDisk, season.requested),
          monitored: season.requested,
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function SeasonMeta({ season }: Readonly<{ season: LedgerSeason }>) {
  const facts = useSeasonFacts(season);
  if (season.episodeCount === 0) {
    return <SeasonAnnounced season={season} />;
  }
  return (
    <Text variant="meta" color="textDim" mt={2}>
      {facts}
    </Text>
  );
}

function SeasonProgress({ season }: Readonly<{ season: LedgerSeason }>) {
  const t = useT();
  const narrow = useBreakpoint() === 'base';
  if (season.requested === 0 || narrow) {
    return null;
  }
  const held = Math.min(season.onDisk, season.requested);
  return (
    <Box w={132} gap={6} shrink={0}>
      <Text variant="meta" color="textDim" textAlign="end">
        {t('monitoring.seasonHeld', { onDisk: held, monitored: season.requested })}
      </Text>
      <Progress
        value={held / season.requested}
        thickness={4}
        color={held === season.requested ? 'success' : 'accent'}
        label={t('monitoring.statOnDisk')}
      />
    </Box>
  );
}
