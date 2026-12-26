import type { Translate } from '@kromatv/i18n';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Icon, type IconName, Row, ScrollArea, Text } from '@kromatv/ui/kit';
import type { ModuleAbout } from '@kromatv/client/modules';
import { SHELF, shelfOf } from '#admin/features/modules/module-shelves';
import { useStepAtLeast } from '#admin/shared/console/step-at-least.hook';
import { extendedSentence } from '#admin/shared/module-permissions/module-permissions-overview';
import type { PermissionSource } from '#admin/shared/module-permissions/module-permissions';

interface Stat {
  label: string;
  value: string;
  icon?: IconName;
}

interface StatsProps {
  about: ModuleAbout;
  version: string | undefined;
  size: number | null | undefined;
  access: PermissionSource | null | undefined;
}

function accessStat(access: PermissionSource | null, t: Translate): Stat {
  const extended = access !== null && extendedSentence(access, t) !== null;
  return {
    label: t('modulePermissions.title'),
    value: t(extended ? 'modulePermissions.extended' : 'modulePermissions.isolated'),
    icon: extended ? 'shield-exclamation' : 'shield-check',
  };
}

function useStats({ about, version, size, access }: StatsProps): Stat[] {
  const t = useT();
  const fmt = useFormat();
  const { title, icon } = SHELF[shelfOf(about.category)];
  const stats: (Stat | null)[] = [
    { label: t('admin.moduleStore.category'), value: t(title), icon },
    { label: t('admin.modulesVersion'), value: version ?? '?' },
    size ? { label: t('admin.moduleStore.size'), value: fmt.bytes(size) } : null,
    about.author ? { label: t('admin.moduleStore.developer'), value: about.author } : null,
    access === undefined ? null : accessStat(access, t),
  ];
  return stats.filter((stat) => stat !== null);
}

function Cell({ stat, first }: Readonly<{ stat: Stat; first: boolean }>) {
  return (
    <Row grow={1} shrink={0} align="stretch">
      {first ? null : <Box w={1} my={4} bg="border" />}
      <Box grow={1} minW={112} px={14} gap={6} align="center">
        <Text variant="overline" color="textDim" lines={1}>
          {stat.label}
        </Text>
        <Row gap={6} align="center" minH={24}>
          {stat.icon ? <Icon name={stat.icon} size={18} color="glyph" /> : null}
          <Text variant="label" lines={1}>
            {stat.value}
          </Text>
        </Row>
      </Box>
    </Row>
  );
}

/** The few facts that settle an install, on one line under a module's name: its
 *  kind, its version, its size, who made it and what it may reach. A narrow
 *  screen scrolls it sideways. */
export function ModuleStats(props: Readonly<StatsProps>) {
  const cells = useStats(props).map((stat, at) => (
    <Cell key={stat.label} stat={stat} first={at === 0} />
  ));
  return useStepAtLeast('md') ? (
    <Row align="stretch">{cells}</Row>
  ) : (
    <ScrollArea orientation="horizontal">
      <Row align="stretch">{cells}</Row>
    </ScrollArea>
  );
}
