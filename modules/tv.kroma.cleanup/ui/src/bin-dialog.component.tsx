import { useT } from '@kromatv/module-sdk';
import { Dialog, Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { BinState } from './api.gen';
import { useBinSettings } from './use-bin-settings.hook';

const EXAMPLE = '/media/.bin';

interface BinDialogProps {
  bin: BinState;
  onClose: () => void;
}

/** Chooses the folder removed files wait in. */
export function BinDialog({ bin, onClose }: Readonly<BinDialogProps>) {
  const t = useT();
  const { folder, setFolder, submit, busy, error } = useFolderChoice(bin, onClose);
  return (
    <Dialog.Root
      open
      onClose={onClose}
      width="sm"
      title={t('admin.acqRecycleBin')}
      description={t('cleanup.binNote')}
    >
      <FolderField folder={folder} error={error} onFolder={setFolder} onSubmit={submit} />
      <Dialog.Footer>
        <Dialog.Actions
          cancelLabel={t('common.cancel')}
          onCancel={onClose}
          confirmLabel={t('common.save')}
          onConfirm={submit}
          busy={busy}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

function useFolderChoice(bin: BinState, onSaved: () => void) {
  const { save, busy, error } = useBinSettings();
  const [folder, setFolder] = useState(bin.folder ?? '');
  const submit = async () => {
    if (await save({ acqRecycleBin: folder.trim() })) {
      onSaved();
    }
  };
  return { folder, setFolder, submit: () => void submit(), busy, error };
}

interface FolderFieldProps {
  folder: string;
  error: string | null;
  onFolder: (next: string) => void;
  onSubmit: () => void;
}

function FolderField({ folder, error, onFolder, onSubmit }: Readonly<FolderFieldProps>) {
  const t = useT();
  return (
    <Field.Root
      label={t('cleanup.binFolder')}
      error={error ?? undefined}
      value={folder}
      onValueChange={onFolder}
    >
      <Field.Input placeholder={EXAMPLE} onSubmit={onSubmit} />
      <Field.Hint>{t('cleanup.binHint')}</Field.Hint>
    </Field.Root>
  );
}
