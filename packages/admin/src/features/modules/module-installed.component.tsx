import type { StoreCatalog, StoreModule } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, ListRow, Section } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { InstalledModuleRow } from '#admin/features/modules/module-installed-row.component';
import { NoMatch } from '#admin/features/modules/module-no-match.component';
import { foundIn } from '#admin/features/modules/module-shelves';
import { isWithdrawn } from '#admin/features/modules/module-withdrawn';
import { type AdminModule, canUpdate } from '#admin/shared/module-api/module-api';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

interface InstalledListProps {
  modules: AdminModule[] | null;
  catalog: StoreCatalog | null;
  query: string;
  updates: ReactNode;
  onOpen: (id: string) => void;
  onChanged: () => void;
}

function NoneInstalled() {
  return (
    <EmptyNote
      icon="apps"
      title="admin.modulesInstalledEmpty"
      hint="admin.modulesInstalledEmptyHint"
    />
  );
}

function updatesBy(catalog: StoreCatalog | null): Map<string, string> {
  const outdated = (catalog?.modules ?? []).filter(canUpdate);
  return new Map<string, string>(outdated.map((m: StoreModule) => [m.id, m.version]));
}

interface HeldProps extends Pick<InstalledListProps, 'catalog' | 'onOpen' | 'onChanged'> {
  shown: readonly AdminModule[];
  flagged: boolean;
}

function Held({ shown, flagged, catalog, onOpen, onChanged }: Readonly<HeldProps>) {
  const t = useT();
  const locale = useLocale();
  const updates = updatesBy(catalog);
  const nameOf = (m: AdminModule) => moduleWords(m, locale).name;
  const sorted = [...shown].sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale));
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title size="shelf">{t('admin.modulesTabInstalled')}</Section.Title>
      </Section.Header>
      <ListRow.Group size="md">
        {sorted.map((m) => (
          <InstalledModuleRow
            key={m.id}
            m={m}
            update={flagged ? updates.get(m.id) : undefined}
            withdrawn={isWithdrawn(m, catalog)}
            onOpen={() => onOpen(m.id)}
            onChanged={onChanged}
          />
        ))}
      </ListRow.Group>
      {catalog && updates.size === 0 ? (
        <Section.Footer>{t('admin.modulesUpToDate')}</Section.Footer>
      ) : null}
    </Section.Root>
  );
}

/** What this server holds: the `updates` waiting, then one row per module with
 *  its switch. A row opens the module's page, and a search leaves only the
 *  modules that answer. */
export function InstalledList({ modules, query, updates, ...held }: Readonly<InstalledListProps>) {
  const shown = foundIn(modules ?? [], query, useLocale());
  if (modules?.length === 0) {
    return <NoneInstalled />;
  }
  if (modules && shown.length === 0) {
    return <NoMatch query={query} />;
  }
  const searching = query.trim() !== '';
  return (
    <Box gap={28}>
      {searching ? null : updates}
      <Held shown={shown} flagged={searching} {...held} />
    </Box>
  );
}
