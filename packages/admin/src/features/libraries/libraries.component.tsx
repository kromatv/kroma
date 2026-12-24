import type { AdminLibrary } from '@kromatv/client/library';
import { Denied, useAdminHost, useCap, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, Grid, ListRow, PageHeader, useBreakpoint } from '@kromatv/ui/kit';
import {
  AddLibraryModal,
  ManageLibraryModal,
} from '#admin/features/libraries/libraries-modals.component';
import { LibraryCard } from '#admin/features/libraries/library-card.component';
import { LibraryRow } from '#admin/features/libraries/library-row.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import { Polled } from '#admin/shared/page/poll-status.component';

const POLL_MS = 8000;

function useLibraries() {
  const { client } = useAdminHost();
  const { reload, ...poll } = usePoll(['admin', 'libraries'], () => client.library.list(), POLL_MS);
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
  return { poll, add, manage };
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

interface ShelfProps extends Pick<Libraries, 'add' | 'manage'> {
  libraries: readonly AdminLibrary[];
}

function LibraryShelf({ libraries, add, manage }: Readonly<ShelfProps>) {
  const phone = useBreakpoint() === 'base';
  if (libraries.length === 0) {
    return (
      <EmptyNote icon="library" title="admin.librariesEmpty" hint="admin.librariesEmptyHint">
        <AddButton onAdd={add} />
      </EmptyNote>
    );
  }
  if (phone) {
    return (
      <ListRow.Group>
        {libraries.map((lib) => (
          <LibraryRow key={lib.id} lib={lib} onPress={() => void manage(lib)} />
        ))}
      </ListRow.Group>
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
  const { poll, ...shelf } = useLibraries();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.librariesTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.librariesSub')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <PageHeader.Action
            icon="plus"
            label={t('admin.addLibrary')}
            onPress={() => void shelf.add()}
          />
        </PageHeader.Actions>
      </PageHeader.Root>
      <Box mt={24}>
        <Polled poll={poll} rows={4}>
          {(data) => <LibraryShelf libraries={data.libraries} {...shelf} />}
        </Polled>
      </Box>
    </>
  );
}

/** The server's libraries, each with its folders, size and last scan, and the
 *  buttons that scan one, change one or add another. */
export function LibrariesScreen() {
  return useCap('library.manage') ? <LibrariesBody /> : <Denied />;
}
