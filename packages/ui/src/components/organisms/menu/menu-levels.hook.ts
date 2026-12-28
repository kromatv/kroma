import { useState } from 'react';
import { type MenuChoices, useMenuChoices } from './menu-choice';
import type { MenuDismissReason, MenuRowState } from './menu-context';
import { choiceState, type MenuSurfaceProps } from './menu-entries.component';
import { firstEnabled, type MenuLevel, type MenuRowSpec, pickRow } from './menu-tree';

function levelAt(root: MenuLevel, trail: readonly number[]): MenuLevel {
  return trail.reduce((level, row) => level.rows[row]?.submenu ?? level, root);
}

interface Trail {
  rows: readonly number[];
  from: number | undefined;
  visit: number;
}

const START: Trail = { rows: [], from: undefined, visit: 0 };

function useTrail({ open }: Readonly<{ open: boolean }>) {
  const [trail, setTrail] = useState(START);
  const [shown, setShown] = useState(open);
  if (open !== shown) {
    setShown(open);
    if (open) {
      setTrail(START);
    }
  }
  return {
    trail,
    push: (row: number) =>
      setTrail({ rows: [...trail.rows, row], from: undefined, visit: trail.visit + 1 }),
    pop: () =>
      setTrail({ rows: trail.rows.slice(0, -1), from: trail.rows.at(-1), visit: trail.visit + 1 }),
  };
}

interface Picking {
  presentation: 'dialog' | 'sheet';
  dismiss: (reason: MenuDismissReason) => void;
  /** As {@link pickRow} takes it. */
  after?: (select: () => void) => void;
}

interface ShownLevel extends Picking {
  level: MenuLevel;
  choices: MenuChoices;
  entry: number;
  push: (row: number) => void;
}

function fireRow(
  { choices, push, dismiss, after }: Readonly<ShownLevel>,
  row: MenuRowSpec,
  index: number,
) {
  if (row.disabled) {
    return;
  }
  if (row.submenu) {
    push(index);
  } else {
    pickRow(row, { choices, dismiss, after });
  }
}

function rowStateAt(at: Readonly<ShownLevel>, index: number): MenuRowState {
  const row = at.level.rows[index];
  return {
    presentation: at.presentation,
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

/** A menu shown one level at a time in one surface: the level that shows, the
 *  way back out of it, and what each of its rows does. */
export function useMenuLevels(
  { open, level: root }: Pick<MenuSurfaceProps, 'open' | 'level'>,
  picking: Picking,
) {
  const choices = useMenuChoices();
  const { trail, push, pop } = useTrail({ open });
  const level = levelAt(root, trail.rows);
  const entry = trail.from ?? firstEnabled(level.rows);
  const at: ShownLevel = { ...picking, level, choices, entry, push };
  return {
    level,
    deep: trail.rows.length > 0,
    visit: trail.visit,
    pop,
    rowAt: (index: number) => rowStateAt(at, index),
  };
}
