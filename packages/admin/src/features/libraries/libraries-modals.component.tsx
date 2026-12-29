import { apiErrorText } from '@kromatv/client';
import type { AdminLibrary } from '@kromatv/client/library';
import type { MessageKey } from '@kromatv/i18n';
import { DeleteLine, useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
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
import { FolderField, FolderListEditor } from '#admin/shared/folders/folder-field.component';
import { type LibKind, normalizeLibKind } from '#admin/features/libraries/library-kind';
import {
  type LibraryLanguages,
  LibraryLanguagesFields,
} from '#admin/features/libraries/library-languages.component';
import { LibraryScanButton } from '#admin/features/libraries/library-scan-button.component';
import { DialogError } from '#admin/shared/dialogs/dialog-error.component';

type Action = ReturnType<typeof useAsyncAction>;

const AUTO = 'auto';

const KINDS: readonly { value: LibKind | typeof AUTO; labelKey: MessageKey }[] = [
  { value: AUTO, labelKey: 'admin.typeAuto' },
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
      value={value || AUTO}
      onValueChange={(next) => onChange(next === AUTO ? '' : normalizeLibKind(next))}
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
      <DialogError error={action.error} />
      <Dialog.Actions
        onCancel={() => call.end(false)}
        cancelLabel={t('common.cancel')}
        onConfirm={create}
        confirmLabel={action.busy ? t('common.creating') : t('common.create')}
        busy={action.busy}
        disabled={!draft.name.trim()}
      />
    </Dialog.Root>
  );
});

function ManageFields({
  edit,
  offered,
}: Readonly<{ edit: LibraryEdit; offered: readonly string[] }>) {
  const t = useT();
  return (
    <>
      <NameAndKindFields draft={edit.draft} />
      <LibraryLanguagesFields
        value={edit.languages}
        offered={offered}
        onChange={edit.setLanguages}
      />
      <Field.Root label={t('admin.scannedFolders')}>
        <FolderListEditor folders={edit.folders} onChange={edit.setFolders} />
      </Field.Root>
      <AutoScanRow edit={edit} />
    </>
  );
}

function useLibraryEdit(lib: AdminLibrary) {
  const draft = useNameAndKind(lib.name, normalizeLibKind(lib.kind));
  const [folders, setFolders] = useState(lib.folders);
  const [autoScan, setAutoScan] = useState(lib.autoScan);
  const [languages, setLanguages] = useState<LibraryLanguages>({
    language: lib.language,
    secondLanguage: lib.secondLanguage,
  });
  return { draft, folders, setFolders, autoScan, setAutoScan, languages, setLanguages };
}

type LibraryEdit = ReturnType<typeof useLibraryEdit>;

function ScanLine({ lib }: Readonly<{ lib: AdminLibrary }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Row between gap={16}>
      <Box shrink={1}>
        <Text variant="label">{t('admin.statLastScan')}</Text>
        <Text variant="meta" color="textDim" mt={2}>
          {fmt.elapsed(lib.lastScan)}
        </Text>
      </Box>
      <LibraryScanButton lib={lib} />
    </Row>
  );
}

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

function DeleteLibrary(props: Readonly<Omit<ManageProps, 'edit'>>) {
  const t = useT();
  const remove = useLibraryRemoval(props);
  return (
    <DeleteLine
      label={t('admin.deleteLibrary')}
      onPress={() => void remove()}
      disabled={props.action.busy}
    />
  );
}

function useLibrarySave({ lib, edit, action, end }: ManageProps) {
  const t = useT();
  const { client } = useAdminHost();
  const { draft, folders, autoScan, languages } = edit;
  const save = async () => {
    await client.library.update(lib.id, {
      name: draft.name.trim(),
      kind: draft.kind,
      folders,
      autoScan,
      ...languages,
    });
    end(true);
  };
  return () => void action.run(save, (cause) => apiErrorText(cause, t('admin.librarySaveFailed')));
}

interface ManageCall {
  lib: AdminLibrary;
  languages: readonly string[];
}

/** Edits a library's name, kind, languages, folders and automatic scan, or
 *  deletes it. Resolves true when the server took a change. */
export const ManageLibraryModal = createCallable<ManageCall, boolean>(
  ({ call, lib, languages }) => {
    const t = useT();
    const edit = useLibraryEdit(lib);
    const action = useAsyncAction();
    const save = useLibrarySave({ lib, edit, action, end: call.end });
    return (
      <Dialog.Root
        open
        title={t('admin.manageLibrary', { name: lib.name })}
        width="lg"
        onClose={() => call.end(false)}
      >
        <ManageFields edit={edit} offered={languages} />
        <ScanLine lib={lib} />
        <DialogError error={action.error} />
        <ConfirmHost>
          <DeleteLibrary lib={lib} action={action} end={call.end} />
        </ConfirmHost>
        <Dialog.Actions
          onCancel={() => call.end(false)}
          cancelLabel={t('common.cancel')}
          onConfirm={save}
          confirmLabel={action.busy ? t('common.saving') : t('common.save')}
          busy={action.busy}
          disabled={!edit.draft.name.trim()}
        />
      </Dialog.Root>
    );
  },
);
