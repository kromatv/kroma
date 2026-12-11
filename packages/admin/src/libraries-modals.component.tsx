import { apiErrorText } from '@kromatv/client';
import type { AdminLibrary } from '@kromatv/client/library';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  ConfirmHost,
  Dialog,
  Field,
  Row,
  Select,
  Switch,
  Text,
  useConfirm,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { FolderField, FolderListEditor } from '#admin/folder-field.component';
import { type LibKind, normalizeLibKind } from '#admin/library-kind';
import { SaveActions } from '#admin/save-actions.component';

type Action = ReturnType<typeof useAsyncAction>;

function SaveFailure({ error }: Readonly<{ error: string | null }>) {
  if (!error) {
    return null;
  }
  return (
    <Text variant="meta" color="danger">
      {error}
    </Text>
  );
}

const KINDS: readonly { value: LibKind; labelKey: MessageKey }[] = [
  { value: '', labelKey: 'admin.typeAuto' },
  { value: 'movies', labelKey: 'admin.typeMovies' },
  { value: 'shows', labelKey: 'admin.typeShows' },
  { value: 'mixed', labelKey: 'admin.typeMixed' },
];

function LibraryTypeSelect({
  value,
  onChange,
}: Readonly<{ value: LibKind; onChange: (kind: LibKind) => void }>) {
  const t = useT();
  return (
    <Select.Root
      label={t('admin.libraryType')}
      value={value}
      onValueChange={(next) => onChange(normalizeLibKind(next))}
    >
      <Select.Trigger />
      {KINDS.map((kind) => (
        <Select.Item key={kind.value} value={kind.value} label={t(kind.labelKey)} />
      ))}
    </Select.Root>
  );
}

function useNameAndKind(startName: string, startKind: LibKind) {
  const [name, setName] = useState(startName);
  const [kind, setKind] = useState(startKind);
  return { name, setName, kind, setKind };
}

type NameAndKind = ReturnType<typeof useNameAndKind>;

function NameAndKindFields({
  draft,
  placeholder,
}: Readonly<{ draft: NameAndKind; placeholder?: string }>) {
  const t = useT();
  return (
    <>
      <Field.Root label={t('admin.name')}>
        <Field.Input
          icon="tag"
          value={draft.name}
          onValueChange={draft.setName}
          placeholder={placeholder}
        />
      </Field.Root>
      <Field.Root label={t('admin.libraryType')}>
        <LibraryTypeSelect value={draft.kind} onChange={draft.setKind} />
      </Field.Root>
    </>
  );
}

function useNewLibrary(onCreated: () => void) {
  const t = useT();
  const { client } = useAdminHost();
  const draft = useNameAndKind('', '');
  const [folder, setFolder] = useState('');
  const action = useAsyncAction();
  const create = () => {
    const name = draft.name.trim();
    const folders = folder.trim() ? [folder.trim()] : [];
    void action.run(
      async () => {
        await client.library.create({ name, kind: draft.kind, folders });
        onCreated();
      },
      (cause) => apiErrorText(cause, t('admin.librarySaveFailed')),
    );
  };
  return { draft, folder, setFolder, create, action };
}

/** Asks for a new library's name, kind and first folder, and creates it.
 *  Resolves true once the server holds it. */
export const AddLibraryModal = createCallable<void, boolean>(({ call }) => {
  const t = useT();
  const { draft, folder, setFolder, create, action } = useNewLibrary(() => call.end(true));
  return (
    <Dialog.Root open title={t('admin.addLibrary')} width="md" onClose={() => call.end(false)}>
      <NameAndKindFields draft={draft} placeholder={t('admin.kindMovies')} />
      <Field.Root label={t('admin.firstFolder')}>
        <FolderField
          value={folder}
          onChange={setFolder}
          placeholder={t('admin.chooseFolder')}
          onClear={() => setFolder('')}
        />
      </Field.Root>
      <SaveFailure error={action.error} />
      <Dialog.Footer>
        <Dialog.Actions
          onCancel={() => call.end(false)}
          cancelLabel={t('common.cancel')}
          onConfirm={create}
          confirmLabel={action.busy ? t('common.creating') : t('common.create')}
          busy={action.busy}
          disabled={!draft.name.trim()}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
});

function useLibraryEdit(lib: AdminLibrary) {
  const draft = useNameAndKind(lib.name, normalizeLibKind(lib.kind));
  const [folders, setFolders] = useState(lib.folders);
  const [autoScan, setAutoScan] = useState(lib.autoScan);
  return { draft, folders, setFolders, autoScan, setAutoScan };
}

type LibraryEdit = ReturnType<typeof useLibraryEdit>;

function AutoScanRow({ edit }: Readonly<{ edit: LibraryEdit }>) {
  const t = useT();
  return (
    <Row between gap={16}>
      <Box shrink={1}>
        <Text variant="label">{t('admin.autoScan')}</Text>
        <Text variant="meta" color="textDim" mt={2}>
          {t('admin.autoScanHint')}
        </Text>
      </Box>
      <Switch
        checked={edit.autoScan}
        onCheckedChange={edit.setAutoScan}
        label={t('admin.autoScan')}
      />
    </Row>
  );
}

interface ManageProps {
  lib: AdminLibrary;
  edit: LibraryEdit;
  action: Action;
  end: (changed: boolean) => void;
}

function useLibraryRemoval({ lib, action, end }: Omit<ManageProps, 'edit'>) {
  const t = useT();
  const confirm = useConfirm();
  const { client } = useAdminHost();
  return async () => {
    const ok = await confirm({
      title: t('common.delete'),
      message: t('admin.confirmDeleteLibrary', { name: lib.name }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (ok) {
      await action.run(() => client.library.delete(lib.id).then(() => end(true)));
    }
  };
}

function ManageActions({ lib, edit, action, end }: Readonly<ManageProps>) {
  const t = useT();
  const { client } = useAdminHost();
  const remove = useLibraryRemoval({ lib, action, end });
  const { draft, folders, autoScan } = edit;
  const save = () =>
    void action.run(
      async () => {
        await client.library.update(lib.id, {
          name: draft.name.trim(),
          kind: draft.kind,
          folders,
          autoScan,
        });
        end(true);
      },
      (cause) => apiErrorText(cause, t('admin.librarySaveFailed')),
    );
  return (
    <SaveActions
      busy={action.busy}
      onCancel={() => end(false)}
      onSave={save}
      saveBlocked={!draft.name.trim()}
      deleteLabel={t('common.delete')}
      onDelete={() => void remove()}
    />
  );
}

/** Edits a library's name, kind, folders and automatic scan, or deletes it.
 *  Resolves true when the server took a change. */
export const ManageLibraryModal = createCallable<{ lib: AdminLibrary }, boolean>(
  ({ call, lib }) => {
    const t = useT();
    const edit = useLibraryEdit(lib);
    const action = useAsyncAction();
    return (
      <Dialog.Root
        open
        title={t('admin.manageLibrary', { name: lib.name })}
        width="lg"
        onClose={() => call.end(false)}
      >
        <NameAndKindFields draft={edit.draft} />
        <Field.Root label={t('admin.scannedFolders')}>
          <FolderListEditor folders={edit.folders} onChange={edit.setFolders} />
        </Field.Root>
        <AutoScanRow edit={edit} />
        <SaveFailure error={action.error} />
        <Dialog.Footer>
          <ConfirmHost>
            <ManageActions lib={lib} edit={edit} action={action} end={call.end} />
          </ConfirmHost>
        </Dialog.Footer>
      </Dialog.Root>
    );
  },
);
