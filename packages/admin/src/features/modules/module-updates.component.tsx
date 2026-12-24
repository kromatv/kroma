import type { StoreModule } from '@kromatv/client/modules';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Button, Icon, ListRow, Row, Text } from '@kromatv/ui/kit';
import type { ActiveModule, OpModule } from '#admin/features/modules/module-ops';
import { ModuleRow } from '#admin/features/modules/module-row.component';
import { OpProgress } from '#admin/features/modules/module-store-action.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

function UpdateRow({
  m,
  op,
  busy,
  onUpdate,
  onOpen,
}: Readonly<{
  m: StoreModule;
  op: OpModule | undefined;
  busy: boolean;
  onUpdate: () => void;
  onOpen: () => void;
}>) {
  const t = useT();
  const fmt = useFormat();
  const review = t(m.widensPermissions ? 'admin.modulesReview' : 'admin.modulesUpdate');
  const action = op ? (
    <OpProgress op={op} />
  ) : (
    <Button variant="glass" size="sm" label={review} onPress={onUpdate} disabled={busy} />
  );
  return (
    <ModuleRow icon={m.icon} name={m.name} onOpen={onOpen} action={action}>
      <Row gap={6}>
        <Text variant="meta" color="textDim">
          v{m.installedVersion}
        </Text>
        <Icon name="arrow-right" size={12} thickness={2.2} color="textDim" />
        <Text variant="meta" color="accentText">
          v{m.version}
        </Text>
        {m.size ? (
          <Text variant="meta" color="textDim">
            · {fmt.bytes(m.size)}
          </Text>
        ) : null}
      </Row>
    </ModuleRow>
  );
}

export function UpdatesList({
  updates,
  active,
  busy,
  error,
  onUpdateAll,
  onUpdate,
  onOpen,
}: Readonly<{
  updates: StoreModule[];
  active: Map<string, ActiveModule>;
  busy: boolean;
  error: string | null;
  onUpdateAll: () => void;
  onUpdate: (id: string) => void;
  onOpen: (id: string) => void;
}>) {
  const t = useT();
  const fmt = useFormat();
  if (updates.length === 0) {
    return (
      <EmptyNote
        icon="circle-check"
        title="admin.modulesUpToDate"
        hint="admin.modulesUpToDateHint"
      />
    );
  }
  const totalSize = updates.reduce((sum, m) => sum + (m.size ?? 0), 0);
  return (
    <Box gap={12}>
      {error && (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      )}
      <Row wrap between gap={12}>
        <Text variant="meta" color="textMuted">
          {t('admin.modulesUpdatesCount', { count: updates.length })}
          {totalSize > 0 && <Text color="textDim"> · {fmt.bytes(totalSize)}</Text>}
        </Text>
        <Button
          variant="primary"
          size="sm"
          label={t('admin.modulesUpdateAll')}
          onPress={onUpdateAll}
          loading={busy}
          disabled={busy}
        />
      </Row>
      <ListRow.Group size="md">
        {updates.map((m) => (
          <UpdateRow
            key={m.id}
            m={m}
            op={active.get(m.id)}
            busy={busy}
            onUpdate={() => onUpdate(m.id)}
            onOpen={() => onOpen(m.id)}
          />
        ))}
      </ListRow.Group>
    </Box>
  );
}
