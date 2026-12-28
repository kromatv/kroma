import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { CheckboxFace } from '#ui/components/atoms/checkbox';
import type { IconName } from '#ui/components/atoms/icon';
import { RadioFace } from '#ui/components/atoms/radio';
import { type MenuRowState, useOptionalMenuRow } from './menu-context';

/** What a row draws, read off its part's props. `composed` is the row the caller
 *  wrote, in place of the icon and the label. */
interface RowFaceSpec {
  label: string;
  icon: IconName | undefined;
  danger: boolean;
  disabled: boolean;
  composed: ReactNode;
  trailing: ReactNode;
  submenu: boolean;
}

const INDICATOR = 20;

/** The checked face of a row that holds a choice: a checkbox in a `multiple`
 *  group, a radio otherwise. <Menu.Item> draws it at the row's start; write it
 *  yourself only in a row you compose. Nothing on a row that holds no choice. */
function Indicator() {
  const row = useOptionalMenuRow();
  if (!row?.choice) {
    return null;
  }
  const { checked, multiple } = row.choice;
  return multiple ? <CheckboxFace checked={checked} /> : <RadioFace checked={checked} />;
}

function Lead({ row }: Readonly<{ row: MenuRowState }>) {
  if (row.choice) {
    return <Indicator />;
  }
  return row.inset ? <Box w={INDICATOR} /> : null;
}

function roleOf(row: MenuRowState): 'menuitem' | 'menuitemcheckbox' | 'menuitemradio' {
  if (!row.choice) {
    return 'menuitem';
  }
  return row.choice.multiple ? 'menuitemcheckbox' : 'menuitemradio';
}

export type { RowFaceSpec };
export { Indicator, Lead, roleOf };
