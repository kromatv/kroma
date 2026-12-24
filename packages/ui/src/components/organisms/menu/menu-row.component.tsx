import { styles, sv, useSv } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { typeSpec as textRoles } from '#ui/core/tokens';
// One row, in both presentations: a row of the D-pad dialog, and a row of the
// pointer's anchored panel. Which one it renders is the surface's decision,
// handed down through the row context.

import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type TextStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { CheckboxFace } from '#ui/components/atoms/checkbox';
import type { Delegate } from '#ui/components/atoms/focusable';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { RadioFace } from '#ui/components/atoms/radio';
import { Text } from '#ui/components/atoms/text';
import { a11yState } from '#ui/lib/a11y/a11y';
import { platformRole } from '#ui/lib/a11y/control-role';
import { CONTROL, useEntryDefaults } from '#ui/lib/field/field-shell';
import { cloneHost } from '#ui/lib/parts/slot.component';
import { type MenuRowState, useOptionalMenuRow } from './menu-context';

const menuItemVariants = sv({
  slots: {
    root: {
      row: true,
      align: 'center',
      gap: 10,
      px: 12,
      py: 9,
      radius: 'md',
      _hover: { bg: 'tint/7' },
    },
    ink: { color: 'text/80' },
  },
  variants: {
    danger: {
      true: { root: { _hover: { bg: 'danger/14' } }, ink: { color: 'danger' } },
    },
    size: {
      sm: {},
      tv: { root: { gap: 18, px: 22, py: 17, radius: 'xl' }, ink: { text: 'labelTv' } },
    },
  },
  defaults: { danger: false, size: 'sm' },
});

type RowSize = 'sm' | 'tv';

const ROW_GLYPH: Record<RowSize, number> = { sm: 16, tv: 28 };

/** The size a row of the D-pad's dialog is drawn at, from the app's own. */
function useDialogRowSize(): RowSize {
  return useEntryDefaults().size === 'tv' ? 'tv' : 'sm';
}

const INDICATOR = 20;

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

interface RowProps {
  row: MenuRowState;
  face: RowFaceSpec;
  delegate: Delegate;
}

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
  const menuItemVariantsScoped = useSv(menuItemVariants);
  const s = useStyles(sDefinition);
  const slots = menuItemVariantsScoped({ danger: face.danger });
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
    // A composed row has no label of its own, and an EMPTY name is worse than
    // none: it hides the words the row does draw.
    accessibilityLabel: face.label || undefined,
    ...a11yState({ disabled: face.disabled, checked: row.choice?.checked, expanded: row.expanded }),
    tabIndex: -1,
    style: look.style,
  };
  const content = <RowFace row={row} face={face} iconSize={15} ink={look.ink} />;
  // The link navigates itself, so the row's own handler only has the menu to
  // close, and it runs first because the router's click is composed after it.
  // An unavailable row keeps its pressable: a link cannot be disabled.
  if (delegate.host && !face.disabled) {
    return cloneHost(delegate.wrap(content), {
      ...at,
      onClick: row.fire,
      onPointerEnter: row.onHoverIn,
    });
  }
  return (
    <HostPressable {...at} host={row.host} onPress={row.fire} onHoverIn={row.onHoverIn}>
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
  );
}

/** One row, as the surface it is drawn in wants it. */
function MenuRow(props: Readonly<RowProps>) {
  if (props.row.presentation === 'panel') {
    return <PanelRow {...props} />;
  }
  return <DialogRow {...props} />;
}

const sDefinition = styles({
  row: { radius: CONTROL.sm.radius },
  active: { bg: 'tint/7' },
  keyed: { ring: 'focusInside' },
  activeDanger: { bg: 'danger/14' },
  disabled: { opacity: 0.4 },
  label: { fontSize: textRoles.meta.size, fontWeight: '600' },
});

export type { RowFaceSpec };
export { Indicator, MenuRow, menuItemVariants, ROW_GLYPH, useDialogRowSize };
