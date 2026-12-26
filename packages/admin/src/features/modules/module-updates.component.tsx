import type { StoreModule } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { Button, Icon, ListRow, Row, Section, Text } from '@kromatv/ui/kit';
import type { ActiveModule, OpModule } from '#admin/features/modules/module-ops';
import { ModuleRow } from '#admin/features/modules/module-row.component';
import { OpProgress } from '#admin/features/modules/module-store-action.component';

interface UpdateRowProps {
  m: StoreModule;
  op: OpModule | undefined;
  busy: boolean;
  onUpdate: () => void;
  onOpen: () => void;
}

function Versions({ m }: Readonly<{ m: StoreModule }>) {
  const fmt = useFormat();
  return (
    <Row wrap gapX={8} gapY={0}>
      <Text variant="meta" color="textDim">
        v{m.installedVersion}
      </Text>
      <Icon name="arrow-right" size={12} thickness={2.2} color="textDim" />
      <Text variant="meta" color="accentText">
        v{m.version}
      </Text>
      {m.size ? (
        <Text variant="meta" color="textDim">
          {fmt.bytes(m.size)}
        </Text>
      ) : null}
    </Row>
  );
}

function UpdateRow({ m, op, busy, onUpdate, onOpen }: Readonly<UpdateRowProps>) {
  const t = useT();
  const { name } = moduleWords(m, useLocale());
  const review = t(m.widensPermissions ? 'admin.modulesReview' : 'admin.modulesUpdate');
  const action = op ? (
    <OpProgress op={op} />
  ) : (
    <Button variant="glass" size="sm" label={review} onPress={onUpdate} disabled={busy} />
  );
  return (
    <ModuleRow icon={m.icon} name={name} onOpen={onOpen} action={action}>
      <Versions m={m} />
    </ModuleRow>
  );
}

interface UpdatesProps {
  updates: readonly StoreModule[];
  active: Map<string, ActiveModule>;
  busy: boolean;
  error: string | null;
  onUpdateAll: () => void;
  onUpdate: (id: string) => void;
  onOpen: (id: string) => void;
}

/** The installed modules the catalog has newer versions of, updated one by one
 *  or all together. Nothing when there is none and nothing went wrong. */
export function Updates({ updates, active, busy, error, ...on }: Readonly<UpdatesProps>) {
  const t = useT();
  if (updates.length === 0 && !error) {
    return null;
  }
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title size="shelf">{t('admin.modulesTabUpdates')}</Section.Title>
        {updates.length > 0 ? (
          <Button
            variant="primary"
            size="sm"
            label={t('admin.modulesUpdateAll')}
            onPress={on.onUpdateAll}
            loading={busy}
            disabled={busy}
          />
        ) : null}
      </Section.Header>
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
      <ListRow.Group size="md">
        {updates.map((m) => (
          <UpdateRow
            key={m.id}
            m={m}
            op={active.get(m.id)}
            busy={busy}
            onUpdate={() => on.onUpdate(m.id)}
            onOpen={() => on.onOpen(m.id)}
          />
        ))}
      </ListRow.Group>
    </Section.Root>
  );
}
