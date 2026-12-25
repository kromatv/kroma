import type { SettingRow } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { Text, useBreakpoint } from '@kromatv/ui/kit';
import { memo } from 'react';
import { Control } from './control.component';
import { SettingLine } from './setting-line.component';
import { SheetRow } from './sheet-row.component';

const EDITED_IN_A_SHEET: ReadonlySet<string> = new Set(['text', 'secret', 'password']);

function SavedNote({ row }: Readonly<{ row: SettingRow }>) {
  const t = useT();
  if (row.applied || row.kind === 'value') {
    return null;
  }
  return (
    <Text variant="overline" color="text/30" mt={2}>
      {t('admin.prefSaved')}
    </Text>
  );
}

function RowNote({ row, refusal }: Readonly<{ row: SettingRow; refusal?: string }>) {
  if (!refusal) {
    return <SavedNote row={row} />;
  }
  return (
    <Text variant="meta" color="danger">
      {refusal}
    </Text>
  );
}

interface RowProps {
  row: SettingRow;
  refusal?: string;
  onChange: (key: string, v: unknown) => void;
}

// Memoised: `applySetting` rebuilds every group and every row array on each
// edit, so without this boundary one keystroke re-rendered every row on the
// page rather than the one that changed.
export const Row = memo(function Row({ row, refusal, onChange }: Readonly<RowProps>) {
  const compact = useBreakpoint() === 'base';
  const change = (v: unknown) => onChange(row.key, v);
  const note = <RowNote row={row} refusal={refusal} />;
  if (compact && EDITED_IN_A_SHEET.has(row.kind)) {
    return <SheetRow row={row} note={note} onCommit={change} />;
  }
  return (
    <SettingLine label={row.label} hint={row.desc} note={note}>
      <Control row={row} onChange={change} />
    </SettingLine>
  );
});
