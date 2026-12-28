import { type ReactNode, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { Dialog } from '#ui/components/organisms/dialog';
import { Drawer } from '#ui/components/organisms/drawer';
import { styles, useBreakpoint } from '#ui/core';
import { createFocusEntry, FocusEntryProvider } from '#ui/lib/focus/focus-entry';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useTDefault } from '#ui/services/i18n';
import { type MenuChoices, useMenuChoices } from './menu-choice';
import type { MenuDismissReason, MenuRowState } from './menu-context';
import { choiceState, MenuEntries, type MenuSurfaceProps } from './menu-entries.component';
import { menuItemVariants, ROW_GLYPH, useDialogRowSize } from './menu-row.component';
import { firstEnabled, type MenuLevel, type MenuRowSpec, pickRow } from './menu-tree';

function dismissReason(pointerDriving: () => boolean): MenuDismissReason {
  return pointerDriving() ? 'outside' : 'back';
}

function levelAt(root: MenuLevel, trail: readonly number[]): MenuLevel {
  return trail.reduce((level, row) => level.rows[row]?.submenu ?? level, root);
}

function LevelEntry({ children }: Readonly<{ children: ReactNode }>) {
  const [entry] = useState(createFocusEntry);
  return <FocusEntryProvider value={entry}>{children}</FocusEntryProvider>;
}

function BackRow({ onPress }: Readonly<{ onPress: () => void }>) {
  const t = useTDefault();
  const size = useDialogRowSize();
  return (
    <Focusable label={t('common.back')} onPress={onPress} sv={menuItemVariants} vars={{ size }}>
      {(focus) => (
        <>
          <Icon name="arrow-left" size={ROW_GLYPH[size]} color="text/80" />
          <Text variant="body" style={focus.slots.ink}>
            {t('common.back')}
          </Text>
        </>
      )}
    </Focusable>
  );
}

interface Trail {
  rows: readonly number[];
  from: number | undefined;
  visit: number;
}

const START: Trail = { rows: [], from: undefined, visit: 0 };

function useTrail({ open }: Readonly<{ open: boolean }>) {
  const [trail, setTrail] = useState(START);
  if (!open && trail !== START) {
    setTrail(START);
  }
  return {
    trail,
    push: (row: number) =>
      setTrail({ rows: [...trail.rows, row], from: undefined, visit: trail.visit + 1 }),
    pop: () =>
      setTrail({ rows: trail.rows.slice(0, -1), from: trail.rows.at(-1), visit: trail.visit + 1 }),
  };
}

interface DialogLevel {
  level: MenuLevel;
  choices: MenuChoices;
  entry: number;
  push: (row: number) => void;
  dismiss: (reason: MenuDismissReason) => void;
}

function fireRow(
  { choices, push, dismiss }: Readonly<DialogLevel>,
  row: MenuRowSpec,
  index: number,
) {
  if (row.disabled) {
    return;
  }
  if (row.submenu) {
    push(index);
  } else {
    pickRow(row, { choices, dismiss });
  }
}

function dialogRow(at: Readonly<DialogLevel>, index: number): MenuRowState {
  const row = at.level.rows[index];
  return {
    presentation: 'dialog',
    active: false,
    entry: index === at.entry && row?.disabled !== true,
    inset: at.level.inset,
    choice: choiceState(row, at.choices),
    fire: () => {
      if (row) {
        fireRow(at, row, index);
      }
    },
  };
}

interface FrameProps {
  open: boolean;
  held: boolean;
  title: string | undefined;
  onClose: () => void;
  children: ReactNode;
}

/** A dialog, or from under the finger that held a row of a phone, a sheet. */
function Frame({ held, title = '', ...frame }: Readonly<FrameProps>) {
  const driven = useInsideFocusScope();
  const phone = useBreakpoint() === 'base' && !driven;
  const tv = useDialogRowSize() === 'tv';
  if (held && phone) {
    return (
      <Drawer.Root {...frame} title={title} side="bottom" panelStyle={s.sheet}>
        <Box style={s.rows}>{frame.children}</Box>
      </Drawer.Root>
    );
  }
  return <Dialog.Root {...frame} title={title} width={tv ? 'md' : 'sm'} />;
}

export function MenuSurfaceDialog(surface: Readonly<MenuSurfaceProps>) {
  const { open, held, onDismiss, level: root } = surface;
  const pointerDriving = usePointerDriving();
  const choices = useMenuChoices();
  const { trail, push, pop } = useTrail({ open });
  const level = levelAt(root, trail.rows);
  const deep = trail.rows.length > 0;
  const close = () => {
    if (deep && !pointerDriving()) {
      pop();
    } else {
      onDismiss(dismissReason(pointerDriving));
    }
  };
  const entry = trail.from ?? firstEnabled(level.rows);
  const at: DialogLevel = { level, choices, entry, push, dismiss: onDismiss };
  return (
    <Frame open={open} held={held} title={level.label} onClose={close}>
      <LevelEntry key={trail.visit}>
        <FocusColumn>
          {deep ? <BackRow onPress={pop} /> : null}
          <MenuEntries entries={level.entries} rowAt={(index) => dialogRow(at, index)} />
        </FocusColumn>
      </LevelEntry>
    </Frame>
  );
}

const s = styles({
  sheet: { bg: 'surface2', radius: 'xl', borderBottomStartRadius: 0, borderBottomEndRadius: 0 },
  rows: { mx: -12 },
});
