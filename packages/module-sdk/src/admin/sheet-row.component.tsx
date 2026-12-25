import type { SettingRow } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { Box, Field } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { DeleteLine } from './delete-line.component';
import { SecretField } from './secret-field.component';
import { SettingLink } from './setting-line.component';
import { SettingSheet } from './setting-sheet.component';

interface EditorProps {
  row: SettingRow;
  open: boolean;
  onClose: () => void;
  onCommit: (v: string) => void;
}

function TextEditor({ row, open, onClose, onCommit }: Readonly<EditorProps>) {
  const stored = typeof row.value === 'string' ? row.value : '';
  const [draft, setDraft] = useState(stored);
  const save = () => {
    if (draft !== stored) {
      onCommit(draft);
    }
    onClose();
  };
  return (
    <SettingSheet open={open} label={row.label} hint={row.desc} onClose={onClose} onSave={save}>
      <Field.Root label={row.label} hideLabel value={draft} onValueChange={setDraft}>
        <Field.Input onSubmit={save} />
      </Field.Root>
    </SettingSheet>
  );
}

function ClearSecret({ onClose, onCommit }: Readonly<Pick<EditorProps, 'onClose' | 'onCommit'>>) {
  const t = useT();
  const clear = () => {
    onCommit('');
    onClose();
  };
  return <DeleteLine label={t('admin.secretClear')} onPress={clear} />;
}

function SecretEditor({ row, open, onClose, onCommit }: Readonly<EditorProps>) {
  const [draft, setDraft] = useState('');
  const configured = Boolean(row.configured);
  const save = () => {
    if (draft.trim()) {
      onCommit(draft);
    }
    onClose();
  };
  return (
    <SettingSheet open={open} label={row.label} hint={row.desc} onClose={onClose} onSave={save}>
      <SecretField
        configured={configured}
        masked={row.kind === 'password'}
        value={draft}
        onValueChange={setDraft}
      />
      {configured ? (
        <Box mt={16}>
          <ClearSecret onClose={onClose} onCommit={onCommit} />
        </Box>
      ) : null}
    </SettingSheet>
  );
}

function useShownValue(row: SettingRow): { value: string; unset: boolean } {
  const t = useT();
  if (row.kind === 'text') {
    const text = typeof row.value === 'string' ? row.value : '';
    return text ? { value: text, unset: false } : { value: t('admin.settingEmpty'), unset: true };
  }
  return row.configured
    ? { value: t('admin.secretSet'), unset: false }
    : { value: t('admin.secretUnset'), unset: true };
}

interface SheetRowProps {
  row: SettingRow;
  note?: ReactNode;
  onCommit: (v: string) => void;
}

/** A text or credential setting on a compact width: its value on the line, and
 *  a sheet to change it in, opened by the line. Each opening starts from what
 *  is stored, never from an abandoned draft. */
export function SheetRow({ row, note, onCommit }: Readonly<SheetRowProps>) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(0);
  const shown = useShownValue(row);
  const Editor = row.kind === 'text' ? TextEditor : SecretEditor;
  const show = () => {
    setOpened((n) => n + 1);
    setOpen(true);
  };
  return (
    <Box>
      <SettingLink label={row.label} hint={row.desc} note={note} {...shown} onPress={show} />
      <Editor
        key={opened}
        row={row}
        open={open}
        onClose={() => setOpen(false)}
        onCommit={onCommit}
      />
    </Box>
  );
}
