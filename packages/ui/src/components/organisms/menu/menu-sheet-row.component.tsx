import { CheckboxFace } from '#ui/components/atoms/checkbox';
import { Icon } from '#ui/components/atoms/icon';
import { ListRow } from '#ui/components/molecules/list-row';
import type { MenuRowState } from './menu-context';
import { type RowFaceSpec, roleOf } from './menu-row-parts';

const CHECK = 20;

function Mark({ checked, multiple }: Readonly<NonNullable<MenuRowState['choice']>>) {
  if (multiple) {
    return <CheckboxFace checked={checked} />;
  }
  return checked ? <Icon name="check" size={CHECK} color="accentText" /> : null;
}

/** A row of a menu in the sheet of a phone: the row every list of the app has. */
export function SheetRow({ row, face }: Readonly<{ row: MenuRowState; face: RowFaceSpec }>) {
  return (
    <ListRow.Root
      role={roleOf(row)}
      label={face.label || undefined}
      icon={face.icon}
      tone={face.danger ? 'danger' : 'neutral'}
      chevron={face.submenu}
      disabled={face.disabled}
      checked={row.choice?.checked}
      onPress={row.fire}
    >
      {face.composed ?? <ListRow.Label>{face.label}</ListRow.Label>}
      {row.choice && !face.composed ? (
        <ListRow.Trailing>
          <Mark {...row.choice} />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}
