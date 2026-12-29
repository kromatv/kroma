import { CheckboxFace } from '#ui/components/atoms/checkbox';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { ListRow } from '#ui/components/molecules/list-row';
import { sv } from '#ui/core';
import { CONTROL } from '#ui/lib/field/field-shell';
import type { MenuRowState } from './menu-context';
import { type RowFaceSpec, roleOf } from './menu-row-parts';

const CHECK = 20;
const GLYPH = 22;

function Mark({ checked, multiple }: Readonly<NonNullable<MenuRowState['choice']>>) {
  if (multiple) {
    return <CheckboxFace checked={checked} />;
  }
  return checked ? <Icon name="check" size={CHECK} color="accentText" /> : null;
}

interface SheetFaceProps {
  row: MenuRowState;
  face: RowFaceSpec;
}

/** A row of a menu in the sheet of a phone: the row every list of the app has. */
export function SheetRow({ row, face }: Readonly<SheetFaceProps>) {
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

const tileVariants = sv({
  slots: {
    root: {
      flex: true,
      minW: 0,
      align: 'center',
      gap: 6,
      px: 8,
      py: CONTROL.md.py,
      radius: CONTROL.md.radius,
      bg: CONTROL.md.bg,
      border: 'border',
    },
    ink: { color: 'text', textAlign: 'center' },
  },
  variants: {
    checked: {
      true: { root: { bg: 'accentSoft', border: 'accent' }, ink: { color: 'accentText' } },
    },
  },
  defaults: { checked: false },
});

/** A row of a menu laid beside others in the sheet of a phone, on a card of its
 *  own: its glyph over its name. */
export function SheetTile({ row, face }: Readonly<SheetFaceProps>) {
  const checked = row.choice?.checked;
  const ink = face.danger ? 'danger' : 'text';
  return (
    <Focusable
      role={roleOf(row)}
      label={face.label || undefined}
      disabled={face.disabled}
      checked={checked}
      onPress={row.fire}
      sv={tileVariants}
      vars={{ checked: checked === true }}
    >
      {({ slots }) => (
        <>
          {face.icon ? (
            <Icon name={face.icon} size={GLYPH} color={checked ? 'accentText' : ink} />
          ) : null}
          <Text variant="meta" lines={2} style={slots.ink}>
            {face.label}
          </Text>
        </>
      )}
    </Focusable>
  );
}
