import type { StoreModule } from '@kromatv/client/modules';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Button, Icon, ListRow, Row, Text } from '@kromatv/ui/kit';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';
import type { ActiveModule, OpModule } from '#admin/features/modules/module-ops';
import { OpProgress } from '#admin/features/modules/module-store.component';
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
  return (
    <ListRow.Root size="md" onPress={onOpen}>
      <ListRow.Leading>
        <ModuleIcon src={m.icon} size={36} />
      </ListRow.Leading>
      <ListRow.Label>{m.name}</ListRow.Label>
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
      <ListRow.Trailing>
        {op ? (
          <OpProgress op={op} />
        ) : (
          <Button
            variant="glass"
            size="sm"
            label={t(m.widensPermissions ? 'admin.modulesReview' : 'admin.modulesUpdate')}
            onPress={onUpdate}
            disabled={busy}
          />
        )}
      </ListRow.Trailing>
    </ListRow.Root>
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
