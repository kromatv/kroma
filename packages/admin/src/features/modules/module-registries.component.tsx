import type { StoreCatalog, StoreRegistry } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Button, ListRow, Section, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  AddRegistryDialog,
  EditRegistryDialog,
} from '#admin/features/modules/module-registry-dialog.component';
import { RegistryRow } from '#admin/features/modules/module-registry-row.component';
import { faceOf } from '#admin/features/modules/registry-kind';
import { type Registries, useRegistries } from '#admin/features/modules/use-registries.hook';

interface RowsProps {
  catalog: StoreCatalog;
  settings: Registries;
  onEdit: (registry: StoreRegistry) => void;
}

function Rows({ catalog, settings, onEdit }: Readonly<RowsProps>) {
  const ranked = [...catalog.registries].sort((a, b) => faceOf(a).rank - faceOf(b).rank);
  return (
    <ListRow.Group size="md">
      {ranked.map((registry) => (
        <RegistryRow
          key={registry.url}
          registry={registry}
          modules={catalog.modules.filter(({ source }) => source === registry.name)}
          busy={settings.busy}
          onTurn={settings.turn}
          onEdit={() => onEdit(registry)}
        />
      ))}
    </ListRow.Group>
  );
}

function OpenDialog({
  open,
  settings,
  onClose,
}: Readonly<{ open: StoreRegistry | 'new'; settings: Registries; onClose: () => void }>) {
  return open === 'new' ? (
    <AddRegistryDialog registries={settings} onClose={onClose} />
  ) : (
    <EditRegistryDialog registry={open} registries={settings} onClose={onClose} />
  );
}

interface RegistriesListProps {
  catalog: StoreCatalog;
  refresh: () => Promise<void>;
}

/** The registries modules come from, in the order they win: the official one,
 *  the community's, then those the operator added, each with what it serves. */
export function RegistriesList({ catalog, refresh }: Readonly<RegistriesListProps>) {
  const t = useT();
  const settings = useRegistries(catalog.registries, refresh);
  const [open, setOpen] = useState<StoreRegistry | 'new' | null>(null);
  const add = () => setOpen('new');
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title size="shelf">{t('admin.registriesTitle')}</Section.Title>
        <Section.Actions>
          <Button size="sm" icon="plus" label={t('admin.registriesAdd')} onPress={add} />
        </Section.Actions>
      </Section.Header>
      <Text variant="meta" color="textMuted">
        {t('admin.moduleStore.registriesHint')}
      </Text>
      {settings.error && !open ? (
        <Text variant="meta" color="danger">
          {settings.error}
        </Text>
      ) : null}
      <Rows catalog={catalog} settings={settings} onEdit={setOpen} />
      {open ? <OpenDialog open={open} settings={settings} onClose={() => setOpen(null)} /> : null}
    </Section.Root>
  );
}
