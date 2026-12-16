import type { TopUser, WatchKind } from '@kromatv/client/admin';
import { resolveImageUrl } from '@kromatv/core';
import { TABULAR, useAdminHost } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import {
  Avatar,
  Box,
  Divider,
  Focusable,
  Icon,
  Row,
  styles,
  Surface,
  sv,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { KIND_SERIES } from '#admin/features/dashboard/chart-palette';
import { kindLabelKey, WATCH_KINDS } from '#admin/features/dashboard/dashboard-filters';
import { dominantKind, kindTotals } from '#admin/features/dashboard/dashboard-kind-totals';
import { PillDot } from '#admin/shared/pills/pill.component';

const FACE = 48;
const HEAD_PAD = 18;
const HEAD_HEIGHT = FACE + HEAD_PAD * 2;

const sDefinition = styles({ rowRule: { borderBottomWidth: 1, borderBottomColor: 'tint/4' } });

const viewerCard = sv({
  base: {
    radius: 'xl',
    border: 'border',
    bg: 'surface1',
    overflow: 'hidden',
    _hover: { border: 'accent/40', bg: 'accentSoft' },
    _focus: { border: 'accent/40', bg: 'accentSoft' },
  },
});

export function TopViewerCard({ user }: Readonly<{ user: TopUser }>) {
  const t = useT();
  const account = user.userId;

  if (!account) {
    return (
      <Surface elevated pad="none" radius="xl" border="border" overflow="hidden">
        <ViewerFace user={user} active={false} />
      </Surface>
    );
  }

  return (
    <AdminLink to="/admin/history" search={{ user: account }}>
      <Focusable sv={viewerCard} label={`${t('admin.viewMemberHistory')} · ${user.username}`}>
        {({ hovered, focused }) => <ViewerFace user={user} active={hovered || focused} />}
      </Focusable>
    </AdminLink>
  );
}

function ViewerFace({ user, active }: Readonly<{ user: TopUser; active: boolean }>) {
  const totals = kindTotals(user.byKind, user.filmsMs, user.tvMs);
  const dominant = dominantKind(totals);
  return (
    <>
      {active ? <ViewerInvite /> : <ViewerTotals user={user} />}
      <Divider color="tint/5" />
      <Box bg={active ? 'accentWash/10' : 'surface2'} px={20} py={11}>
        <Text variant="label">{user.username}</Text>
      </Box>
      <Divider color="tint/5" />
      <Box>
        {WATCH_KINDS.map((kind) => (
          <KindRow key={kind} kind={kind} watchedMs={totals[kind]} dominant={kind === dominant} />
        ))}
      </Box>
    </>
  );
}

function ViewerInvite() {
  const t = useT();
  return (
    <Row gap={10} px={20} h={HEAD_HEIGHT} bg="accent">
      <Icon name="history" size={18} color="accentInk" />
      <Text variant="label" color="accentInk">
        {t('admin.viewMemberHistory')}
      </Text>
    </Row>
  );
}

function ViewerTotals({ user }: Readonly<{ user: TopUser }>) {
  const { apiBase } = useAdminHost();
  const t = useT();
  const fmt = useFormat();
  return (
    <Row gap={14} px={20} h={HEAD_HEIGHT}>
      <Avatar
        name={user.username}
        src={resolveImageUrl(apiBase, user.avatarUrl)}
        size={FACE}
        circle
      />
      <Box>
        <Text variant="h2">{t('admin.plays', { count: user.plays })}</Text>
        <Text variant="meta" color="textMuted">
          {fmt.duration(user.watchedMs)}
        </Text>
      </Box>
    </Row>
  );
}

interface KindRowProps {
  kind: WatchKind;
  watchedMs: number;
  dominant: boolean;
}

function KindRow({ kind, watchedMs, dominant }: Readonly<KindRowProps>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const fmt = useFormat();
  return (
    <Row between px={20} py={11} bg={dominant ? 'accentWash/16' : 'transparent'} style={s.rowRule}>
      <Row gap={8}>
        <PillDot tone={KIND_SERIES[kind]} size={7} />
        <Text variant="meta" color={dominant ? 'accentText' : 'textMuted'}>
          {t(kindLabelKey(kind))}
        </Text>
      </Row>
      <Text variant="meta" color={dominant ? 'accentText' : 'textMuted'} style={TABULAR}>
        {fmt.duration(watchedMs)}
      </Text>
    </Row>
  );
}
