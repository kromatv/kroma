import type { Translate } from '@kromatv/i18n';
import { useFormat, useT } from '@kromatv/ui';
import { FactStrip, type IconName } from '@kromatv/ui/kit';
import type { ModuleAbout } from '@kromatv/client/modules';
import { SHELF, shelfOf } from '#admin/features/modules/module-shelves';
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

/** The few facts that settle an install, on one line under a module's name: its
 *  kind, its version, its size, who made it and what it may reach. */
export function ModuleStats(props: Readonly<StatsProps>) {
  return (
    <FactStrip.Root>
      {useStats(props).map(({ label, value, icon }) => (
        <FactStrip.Item key={label}>
          <FactStrip.Label>{label}</FactStrip.Label>
          <FactStrip.Value icon={icon}>{value}</FactStrip.Value>
        </FactStrip.Item>
      ))}
    </FactStrip.Root>
  );
}
