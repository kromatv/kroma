import { styles, sv } from '#ui/core';
import { typeSpec as textRoles } from '#ui/core/tokens';

import type { ComponentType } from 'react';
import { Pressable, type PressableProps, type StyleProp, type TextStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import type { Delegate } from '#ui/components/atoms/focusable';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { a11yState } from '#ui/lib/a11y/a11y';
import { platformRole } from '#ui/lib/a11y/control-role';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusPlace } from '#ui/lib/focus/focus-place.component';
import { cloneHost } from '#ui/lib/parts/slot.component';
import type { MenuRowState } from './menu-context';
import { Lead, type RowFaceSpec, roleOf } from './menu-row-parts';
import { SheetRow, SheetTile } from './menu-sheet-row.component';

const menuItemVariants = sv({
  slots: {
    root: {
      row: true,
      align: 'center',
      gap: 10,
      px: 12,
      py: 9,
      radius: 'md',
      ':hover': { bg: 'tint/7' },
    },
    ink: { color: 'text/80' },
  },
  variants: {
    danger: {
      true: { root: { ':hover': { bg: 'danger/14' } }, ink: { color: 'danger' } },
    },
    size: {
      sm: {},
      md: { root: { gap: 14, minH: 58 } },
      tv: { root: { gap: 18, px: 22, py: 17, radius: 'xl' }, ink: { text: 'labelTv' } },
    },
  },
  defaults: { danger: false, size: 'sm' },
});

const ROW_GLYPH: Record<ControlSize, number> = { sm: 16, md: 22, tv: 28 };

/** The size a row of a dialog or a sheet is drawn at, from the app's own. */
function useDialogRowSize(): ControlSize {
  return useEntryDefaults().size;
}

interface RowProps {
  row: MenuRowState;
  face: RowFaceSpec;
  delegate: Delegate;
}

function RowFace({
  row,
  face,
  iconSize,
  ink,
}: Readonly<{
  row: MenuRowState;
  face: RowFaceSpec;
  iconSize: number;
  ink: StyleProp<TextStyle>;
}>) {
  const glyph = face.danger ? 'danger' : 'text/80';
  return (
    <>
      {face.composed ? null : <Lead row={row} />}
      {face.composed ?? (
        <>
          {face.icon ? <Icon name={face.icon} size={iconSize} color={glyph} /> : null}
          <Text variant="body" style={ink}>
            {face.label}
          </Text>
        </>
      )}
      <Box flex />
      {face.trailing}
      {face.submenu ? <Icon name="chevron-right" size={iconSize} color="textMuted" /> : null}
    </>
  );
}

function usePanelRowLook(row: MenuRowState, face: RowFaceSpec) {
  const slots = menuItemVariants({ danger: face.danger });
  const wash = face.danger ? s.activeDanger : s.active;
  return {
    ink: [slots.ink, s.label],
    style: [
      slots.root,
      s.row,
      row.active ? wash : null,
      row.active && row.keyed ? s.keyed : null,
      face.disabled ? s.disabled : null,
    ],
  };
}

function PanelRow({ row, face, delegate }: Readonly<RowProps>) {
  const look = usePanelRowLook(row, face);
  const at = {
    nativeID: row.nativeID,
    accessibilityRole: platformRole(roleOf(row)),
    // An empty name would hide the words the row draws from a screen reader.
    accessibilityLabel: face.label || undefined,
    ...a11yState({ disabled: face.disabled, checked: row.choice?.checked, expanded: row.expanded }),
    tabIndex: -1,
    style: look.style,
  };
  const content = <RowFace row={row} face={face} iconSize={15} ink={look.ink} />;
  // A link cannot be disabled, so an unavailable row keeps its pressable.
  if (delegate.host && !face.disabled) {
    return cloneHost(delegate.wrap(content), {
      ...at,
      onClick: row.fire,
      onPointerEnter: row.onHoverIn,
    });
  }
  return (
    <HostPressable
      {...at}
      host={row.host}
      disabled={face.disabled}
      onPress={row.fire}
      onHoverIn={row.onHoverIn}
    >
      {content}
    </HostPressable>
  );
}

function HostPressable({
  host,
  ...pressable
}: Readonly<PressableProps & { host: MenuRowState['host'] }>) {
  return <Pressable {...pressable} ref={host} />;
}

function DialogRow({ row, face }: Readonly<RowProps>) {
  const size = useDialogRowSize();
  return (
    <FocusPlace at={row.place}>
      <Focusable
        role={roleOf(row)}
        label={face.label || undefined}
        disabled={face.disabled}
        checked={row.choice?.checked}
        autoFocus={row.entry}
        onPress={row.fire}
        sv={menuItemVariants}
        vars={{ danger: face.danger, size }}
      >
        {(focus) => (
          <RowFace
            row={row}
            face={{ ...face, trailing: null }}
            iconSize={ROW_GLYPH[size]}
            ink={focus.slots.ink}
          />
        )}
      </Focusable>
    </FocusPlace>
  );
}

const ROWS: Record<MenuRowState['presentation'], ComponentType<RowProps>> = {
  panel: PanelRow,
  dialog: DialogRow,
  sheet: SheetRow,
  tile: SheetTile,
};

/** One row, as the surface it is drawn in wants it. */
function MenuRow(props: Readonly<RowProps>) {
  const Row = ROWS[props.row.presentation];
  return <Row {...props} />;
}

const s = styles({
  row: { radius: CONTROL.sm.radius },
  active: { bg: 'tint/7' },
  keyed: { ring: 'focusInside' },
  activeDanger: { bg: 'danger/14' },
  disabled: { opacity: 0.4 },
  label: { fontSize: textRoles.meta.size, fontWeight: '600' },
});

export { MenuRow, menuItemVariants, ROW_GLYPH, useDialogRowSize };
