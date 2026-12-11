import type { AdminLibrary } from '@kromatv/client/library';
import { Denied, useAdminHost, useCap, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, EmptyState, Grid, PageHeader, TableSkeleton } from '@kromatv/ui/kit';
import { AddLibraryModal, ManageLibraryModal } from '#admin/libraries-modals.component';
import { LibraryCard } from '#admin/library-card.component';

const POLL_MS = 8000;

function useLibraries() {
  const { client } = useAdminHost();
  const { data, reload } = usePoll(['admin', 'libraries'], () => client.library.list(), POLL_MS);
  const add = async () => {
    if (await AddLibraryModal.call()) {
      await reload();
    }
  };
  const manage = async (lib: AdminLibrary) => {
    if (await ManageLibraryModal.call({ lib })) {
      await reload();
    }
  };
  return { libraries: data?.libraries ?? null, add, manage };
}

type Libraries = ReturnType<typeof useLibraries>;

function AddButton({ onAdd }: Readonly<{ onAdd: Libraries['add'] }>) {
  const t = useT();
  return (
    <Button
      variant="primary"
      icon="plus"
      label={t('admin.addLibrary')}
      onPress={() => void onAdd()}
    />
  );
}

function LibraryGrid({ libraries, add, manage }: Readonly<Libraries>) {
  const t = useT();
  if (libraries === null) {
    return <TableSkeleton rows={4} />;
  }
  if (libraries.length === 0) {
    return (
      <EmptyState.Root icon="library">
        <EmptyState.Title>{t('admin.noLibraries')}</EmptyState.Title>
        <EmptyState.Actions>
          <AddButton onAdd={add} />
        </EmptyState.Actions>
      </EmptyState.Root>
    );
  }
  return (
    <Grid min={320} gap={16}>
      {libraries.map((lib) => (
        <LibraryCard key={lib.id} lib={lib} onManage={() => void manage(lib)} />
      ))}
    </Grid>
  );
}

function LibrariesBody() {
  const t = useT();
  const shelf = useLibraries();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.librariesTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.librariesSub')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <AddButton onAdd={shelf.add} />
        </PageHeader.Actions>
      </PageHeader.Root>
      <Box mt={24}>
        <LibraryGrid {...shelf} />
      </Box>
    </>
  );
}

/** The server's libraries, each with its folders, size and last scan, and the
 *  buttons that scan one, change one or add another. */
export function LibrariesScreen() {
  return useCap('library.manage') ? <LibrariesBody /> : <Denied />;
}
