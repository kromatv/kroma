import type { MonitoredSummary } from '@kromatv/client/monitoring';
import type { RequestLedgerView } from '@kromatv/client/requests';
import { resolveImageUrl, sizedImageUrl } from '@kromatv/core';
import { ModuleSlot, useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  IconButton,
  Img,
  Row,
  Surface,
  styles,
  Text,
  Tooltip,
  useBreakpoint,
  useConfirm,
  useStyles,
} from '@kromatv/ui/kit';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { KindPill } from '#admin/shared/pills/kind-pill.component';
import { airStatusKey, showTotals } from '#admin/features/monitoring/monitoring-model';
import { PosterArt } from '#admin/shared/titles/poster-art.component';

const POSTER_W = { base: 88, md: 132 } as const;
const PAD_X = { base: 18, md: 28 } as const;
const PAD_Y = { base: 20, md: 26 } as const;

const SURFACE = 'var(--kroma-surface-2)';

const sDefinition = styles({
  art: { fill: true, opacity: 0.42 },
  sideFade: {
    backgroundImage: [
      `linear-gradient(90deg, ${SURFACE} 0%,`,
      `color-mix(in srgb, ${SURFACE} 96%, transparent) 42%,`,
      `color-mix(in srgb, ${SURFACE} 80%, transparent) 70%,`,
      `color-mix(in srgb, ${SURFACE} 62%, transparent) 100%)`,
    ].join(' '),
  },
  bottomFade: {
    backgroundImage: `linear-gradient(0deg, ${SURFACE} 0%, color-mix(in srgb, ${SURFACE} 55%, transparent) 78%)`,
  },
});

interface HeroProps {
  ledger: RequestLedgerView;
  monitored: MonitoredSummary | null;
  busy: boolean;
  onFollow: () => void;
  onSearch: () => void;
  onUnfollow: () => void;
}

interface ActionsProps extends Omit<HeroProps, 'monitored'> {
  missing: number | null;
  stretch: boolean;
}

function HeroText({ ledger, monitored }: Readonly<Pick<HeroProps, 'ledger' | 'monitored'>>) {
  return (
    <>
      <KindPill kind={ledger.kind} />
      <Text variant="h1" lines={2} accessibilityRole="header">
        {ledger.title}
      </Text>
      <MetaLine ledger={ledger} monitored={monitored} />
      {ledger.overview ? (
        <Text variant="meta" color="textDim" lines={3} maxW={620} mt={2}>
          {ledger.overview}
        </Text>
      ) : null}
    </>
  );
}

export function MonitoringHero({ monitored, ...acts }: Readonly<HeroProps>) {
  const { ledger } = acts;
  const narrow = useBreakpoint() === 'base';
  const actions = <HeroActions {...acts} missing={monitored?.missing ?? null} stretch={narrow} />;
  return (
    <Surface tone="raised" radius="xl" pad="none" overflow="hidden">
      <Backdrop url={ledger.backdropUrl} />
      <Box px={PAD_X} py={PAD_Y} gap={16}>
        <Row gap={{ base: 16, md: 24 }} align="flex-start" wrap={false}>
          <PosterArt
            url={sizedImageUrl(ledger.posterUrl, 264)}
            title={ledger.title}
            w={POSTER_W}
            aspect={2 / 3}
            radius="md"
          />
          <Box flex minW={0} gap={10}>
            <HeroText ledger={ledger} monitored={monitored} />
            {narrow ? null : actions}
          </Box>
        </Row>
        {narrow ? actions : null}
      </Box>
    </Surface>
  );
}

function MetaLine({ ledger, monitored }: Readonly<Pick<HeroProps, 'ledger' | 'monitored'>>) {
  const t = useT();
  const totals = showTotals(ledger.seasons);
  const status = airStatusKey(monitored?.airStatus ?? null);
  const show = ledger.kind === 'show';
  const parts = [
    ledger.year ? String(ledger.year) : null,
    show ? t('content.seasonCount', { count: totals.seasons }) : null,
    show ? t('content.episodeCount', { count: totals.episodes }) : null,
    status ? t(status) : monitored?.airStatus,
  ].filter(Boolean);
  return (
    <Text variant="meta" color="textDim">
      {parts.join(' · ')}
    </Text>
  );
}

function Backdrop({ url }: Readonly<{ url: string | null }>) {
  const s = useStyles(sDefinition);
  const { apiBase } = useAdminHost();
  if (!url) {
    return null;
  }
  return (
    <>
      <Img
        src={resolveImageUrl(apiBase, sizedImageUrl(url, 1280))}
        fit="cover"
        fill
        style={s.art}
      />
      <Box fill style={s.sideFade} />
      <Box fill style={s.bottomFade} />
    </>
  );
}

function useUnfollow({ ledger, onUnfollow }: Pick<ActionsProps, 'ledger' | 'onUnfollow'>) {
  const t = useT();
  const confirm = useConfirm();
  return async () => {
    const ok = await confirm({
      title: t('monitoring.unfollowConfirm', { title: ledger.title }),
      message: t('monitoring.unfollowConfirmHint'),
      confirmLabel: t('monitoring.unfollow'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (ok) {
      onUnfollow();
    }
  };
}

function FollowButton({
  ledger,
  missing,
  busy,
  stretch,
  onFollow,
  onUnfollow,
}: Readonly<ActionsProps>) {
  const t = useT();
  const stop = useUnfollow({ ledger, onUnfollow });
  const followed = missing !== null;
  return (
    <Box w={stretch ? '100%' : undefined}>
      <Button
        size="sm"
        icon={followed ? 'radar' : 'radar-off'}
        variant={followed ? 'glass' : 'primary'}
        active={followed}
        pressed={followed}
        block={stretch}
        label={t(followed ? 'monitoring.followedState' : 'monitoring.follow')}
        onPress={() => (followed ? void stop() : onFollow())}
        loading={busy}
      />
    </Box>
  );
}

function SearchMissing({ missing, busy, stretch, onSearch }: Readonly<ActionsProps>) {
  const t = useT();
  if (missing === null || missing <= 0) {
    return null;
  }
  return (
    <Box w={stretch ? '100%' : undefined}>
      <Button
        size="sm"
        icon="search"
        block={stretch}
        label={t('monitoring.searchMissingCount', { count: missing })}
        onPress={onSearch}
        loading={busy}
      />
    </Box>
  );
}

function OpenInLibrary({ ledger }: Readonly<Pick<HeroProps, 'ledger'>>) {
  const t = useT();
  if (!ledger.localId) {
    return null;
  }
  return (
    <Tooltip label={t('monitoring.openInLibrary')}>
      <AdminLink
        to={ledger.kind === 'show' ? '/shows/$id' : '/movies/$id'}
        params={{ id: ledger.localId }}
      >
        <IconButton
          control="sm"
          variant="glass"
          icon="external-link"
          label={t('monitoring.openInLibrary')}
        />
      </AdminLink>
    </Tooltip>
  );
}

function HeroActions(props: Readonly<ActionsProps>) {
  const { ledger } = props;
  return (
    <Row wrap gap={10} align="center">
      <FollowButton {...props} />
      <SearchMissing {...props} />
      <ModuleSlot
        name="monitoring.search"
        kind={ledger.kind}
        tmdbId={ledger.tmdbId}
        title={ledger.title}
        season={null}
        episode={null}
        compact={false}
      />
      <OpenInLibrary ledger={ledger} />
    </Row>
  );
}
