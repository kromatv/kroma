import { useState } from 'react';
import { useFocusOrder } from '#ui/lib/focus/focus-order.hook';
import { type MenuChoices, useMenuChoices } from './menu-choice';
import type { MenuDismissReason, MenuRowState } from './menu-context';
import { choiceState, type MenuSurfaceProps } from './menu-entries.component';
import { firstEnabled, levelsAlong, type MenuLevel, pickRow, type RowEntry } from './menu-tree';

interface Trail {
  rows: readonly number[];
  from: number | undefined;
  visit: number;
}

const START: Trail = { rows: [], from: undefined, visit: 0 };

type Shown = Pick<MenuSurfaceProps, 'open' | 'level'>;

function useTrail({ open, level: root }: Shown) {
  const [trail, setTrail] = useState(START);
  const [shown, setShown] = useState(open);
  if (open !== shown) {
    setShown(open);
    if (open) {
      setTrail(START);
    }
  }
  const { levels, level } = levelsAlong(root, trail.rows);
  const rows = trail.rows.slice(0, levels.length - 1);
  const visit = trail.visit + 1;
  return {
    trail,
    level,
    deep: rows.length > 0,
    push: (row: number) => setTrail({ rows: [...rows, row], from: undefined, visit }),
    pop: () => setTrail({ rows: rows.slice(0, -1), from: rows.at(-1), visit }),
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
  places: ReadonlyMap<string, number>;
  push: (row: number) => void;
}

function fireRow({ choices, push, dismiss, after }: Readonly<ShownLevel>, { row, spec }: RowEntry) {
  if (spec.submenu) {
    push(row);
  } else {
    pickRow(spec, { choices, dismiss, after });
  }
}

function rowStateAt(at: Readonly<ShownLevel>, entry: RowEntry): MenuRowState {
  const { row, spec } = entry;
  return {
    presentation: at.presentation,
    active: false,
    entry: row === at.entry && !spec.disabled,
    place: at.places.get(spec.id),
    inset: at.level.inset,
    choice: choiceState(spec, at.choices),
    fire: () => fireRow(at, entry),
  };
}

/** A menu shown one level at a time in one surface: the level that shows, the
 *  way back out of it, and what each of its rows does. */
export function useMenuLevels(surface: Shown, picking: Picking) {
  const choices = useMenuChoices();
  const { trail, level, deep, push, pop } = useTrail(surface);
  const entry = trail.from ?? firstEnabled(level.rows);
  const places = useFocusOrder(level.rows.map(({ id }) => id));
  const at: ShownLevel = { ...picking, level, choices, entry, places, push };
  return {
    level,
    deep,
    visit: trail.visit,
    pop,
    rowAt: (row: RowEntry) => rowStateAt(at, row),
  };
}
