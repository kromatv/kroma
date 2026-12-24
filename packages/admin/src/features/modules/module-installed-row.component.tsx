import { moduleWords } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { ListRow, Row, Switch, Text } from '@kromatv/ui/kit';
import { useModuleToggle } from '#admin/features/modules/module-data.hook';
import { Flags, type FlagsProps, sourceKey } from '#admin/features/modules/module-flags';
import { useInstalledIcon } from '#admin/features/modules/module-icon.component';
import { ModuleRow } from '#admin/features/modules/module-row.component';
import type { AdminModule } from '#admin/shared/module-api/module-api';

/** What a row of an installed module takes, whichever way it is drawn. */
export interface InstalledRowProps extends FlagsProps {
  onOpen: () => void;
  onChanged: () => void;
}

const isStalled = (m: AdminModule) => m.enabled && m.hasSidecar && !m.running;

function Origin({ m }: Readonly<{ m: AdminModule }>) {
  const t = useT();
  const source = sourceKey(m);
  return (
    <ListRow.Hint>
      v{m.version}
      {source ? ` · ${t(source)}` : ''}
      {isStalled(m) ? <Text color="danger"> · {t('admin.modulesNotRunning')}</Text> : null}
    </ListRow.Hint>
  );
}

/** An installed module on a phone: its name, where it came from and what sets
 *  it apart, with its switch beside it. */
export function InstalledModuleRow({
  m,
  onOpen,
  onChanged,
  ...flags
}: Readonly<InstalledRowProps>) {
  const toggler = useModuleToggle(m.id, onChanged);
  const { name } = moduleWords(m, useLocale());
  const flip = toggler.busy ? undefined : (on: boolean) => void toggler.toggle(on);
  return (
    <ModuleRow
      icon={useInstalledIcon(m.id)}
      name={name}
      onOpen={onOpen}
      action={<Switch checked={m.enabled} onCheckedChange={flip} label={name} />}
    >
      <Origin m={m} />
      <Row wrap gap={6}>
        <Flags m={m} {...flags} />
      </Row>
      {toggler.error ? (
        <Text variant="meta" color="danger">
          {toggler.error}
        </Text>
      ) : null}
    </ModuleRow>
  );
}
