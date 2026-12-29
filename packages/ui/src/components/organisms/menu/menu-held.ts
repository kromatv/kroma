import type { A11yAction } from '#ui/lib/a11y/a11y';
import type { HeldGroup, HeldLine } from '#ui/lib/surface/held-menu';
import type { MenuChoices } from './menu-choice';
import { choiceState } from './menu-entries.component';
import { isRule, type MenuEntry, type MenuLevel, type MenuRowSpec } from './menu-tree';

interface Block extends HeldGroup {
  lines: HeldLine[];
}

const PLAIN: Omit<HeldGroup, 'lines'> = { label: undefined, row: false };

const block = (heading: Omit<HeldGroup, 'lines'>): Block => ({ ...heading, lines: [] });

function rowsIn(entries: readonly MenuEntry[]): number[] {
  return entries.flatMap((entry) => {
    if (entry.kind === 'group') {
      return rowsIn(entry.entries);
    }
    return entry.kind === 'row' ? [entry.row] : [];
  });
}

function lineOf(row: MenuRowSpec, choices: MenuChoices): HeldLine {
  const { id, label, icon, danger, disabled, submenu } = row;
  const choice = choiceState(row, choices);
  return {
    id,
    label,
    icon,
    danger,
    disabled,
    checked: choice?.checked === true,
    stays: choice?.multiple === true,
    groups: submenu ? heldGroups(submenu, choices) : [],
  };
}

/** A level as the blocks a system's menu lists: one for each group, and one for
 *  the rows between two separators. */
function heldGroups(level: MenuLevel, choices: MenuChoices): readonly HeldGroup[] {
  let current = block(PLAIN);
  const blocks = [current];
  const start = (heading = PLAIN) => {
    current = block(heading);
    blocks.push(current);
  };
  const add = (entry: MenuEntry) => {
    const rows = rowsIn([entry]);
    const specs = level.rows.filter((_, index) => rows.includes(index));
    current.lines.push(...specs.map((spec) => lineOf(spec, choices)));
  };
  for (const entry of level.entries) {
    if (entry.kind === 'group') {
      start({ label: entry.name, row: entry.row });
      add(entry);
      start();
    } else if (entry.kind === 'row') {
      add(entry);
    } else if (isRule(entry.element)) {
      start();
    }
  }
  return blocks.filter(({ lines }) => lines.length > 0);
}

/** The row of a menu a system names by its id, in whichever submenu it is. */
function rowNamed(level: MenuLevel, id: string): MenuRowSpec | undefined {
  for (const row of level.rows) {
    const found = row.id === id ? row : row.submenu && rowNamed(row.submenu, id);
    if (found) {
      return found;
    }
  }
  return undefined;
}

/** The actions of a menu a screen reader lists on the region itself. */
function spokenActions({ rows }: MenuLevel): readonly A11yAction[] {
  return rows.flatMap(({ id, label, disabled, select }) =>
    select && !disabled ? [{ key: id, label, onSelect: select }] : [],
  );
}

export { heldGroups, rowNamed, spokenActions };
