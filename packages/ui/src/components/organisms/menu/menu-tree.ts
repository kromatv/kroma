import {
  isValidElement,
  type JSXElementConstructor,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { IconName } from '#ui/components/atoms/icon';
import { nameOf } from '#ui/lib/a11y/name-of';
import { directChildren, partsOf } from '#ui/lib/parts/parts';
import type { ChoiceSpec, MenuChoices, MenuGroupProps } from './menu-choice';
import type { MenuDismissReason } from './menu-context';
import { Group, GroupLabel, Header, Panel, Separator } from './menu-group.component';
import { Item, labelOf, type MenuItemProps } from './menu-item';
import { type MenuSubmenuProps, Submenu } from './menu-submenu.component';

/** One row the keys can land on, in the order the rows were written. `select`
 *  is absent on a row that delegates, whose link is what activation reaches. */
interface MenuRowSpec {
  id: string;
  label: string;
  icon: IconName | undefined;
  danger: boolean;
  disabled: boolean;
  select: (() => void) | undefined;
  submenu: MenuLevel | undefined;
  choice: { group: string; value: string } | undefined;
}

/** A row where it is written, with its place among the rows of its level. */
interface RowEntry {
  kind: 'row';
  element: ReactElement;
  row: number;
  spec: MenuRowSpec;
}

type MenuEntry =
  | RowEntry
  | {
      kind: 'group';
      key: string;
      labelled: boolean;
      row: boolean;
      name: string | undefined;
      entries: readonly MenuEntry[];
    }
  | { kind: 'face'; element: ReactElement };

/** One menu's worth of entries, the Root's or a submenu's, and its rows. */
interface MenuLevel {
  path: string;
  label: string | undefined;
  entries: readonly MenuEntry[];
  rows: readonly MenuRowSpec[];
  inset: boolean;
}

interface Walk {
  rows: MenuRowSpec[];
  choices: ChoiceSpec[];
  group: string | undefined;
}

const FACES: ReadonlySet<unknown> = new Set([GroupLabel, Header, Separator]);
const ENTRIES: ReadonlySet<unknown> = new Set([Item, Submenu, Group, Panel, ...FACES]);

function isPart<P>(node: ReactElement, part: JSXElementConstructor<P>): node is ReactElement<P> {
  return node.type === part;
}

/** Whether an entry is the line between two blocks of rows. */
function isRule(node: ReactElement): boolean {
  return node.type === Separator;
}

/** Whether an entry says what the menu acts for. */
function isHeader(node: ReactElement): node is ReactElement<{ children: ReactNode }> {
  return node.type === Header;
}

/** Whether a Root's child belongs in its surface rather than in place. */
function isEntry(node: ReactNode): node is ReactElement {
  return isValidElement(node) && ENTRIES.has(node.type);
}

function rowEntry(element: ReactElement, walk: Walk, spec: MenuRowSpec): MenuEntry {
  walk.rows.push(spec);
  return { kind: 'row', element, row: walk.rows.length - 1, spec };
}

function itemRow(props: MenuItemProps, group: string | undefined, id: string): MenuRowSpec {
  const { value, icon, tone } = props;
  return {
    id,
    label: labelOf(props),
    icon,
    danger: tone === 'danger',
    disabled: props.disabled === true,
    select: props.onSelect,
    submenu: undefined,
    choice: group !== undefined && value !== undefined ? { group, value } : undefined,
  };
}

function submenuRow(props: MenuSubmenuProps, walk: Walk, path: string): MenuRowSpec {
  return {
    id: path,
    label: props.label,
    icon: props.icon,
    danger: false,
    disabled: props.disabled === true,
    select: undefined,
    submenu: levelOf(props.children, { label: props.label, path, choices: walk.choices }),
    choice: undefined,
  };
}

function groupEntry(props: MenuGroupProps, walk: Walk, path: string): MenuEntry {
  const holds = partsOf(props.children, Item).some((item) => item.props.value !== undefined);
  if (holds) {
    walk.choices.push({ id: path, props });
  }
  const inner: Walk = { ...walk, group: holds ? path : walk.group };
  const heading = partsOf(props.children, GroupLabel);
  return {
    kind: 'group',
    key: path,
    labelled: heading.length > 0,
    row: props.row === true,
    name: nameOf(heading),
    entries: entriesOf(props.children, inner, path),
  };
}

function entryOf(child: ReactElement, walk: Walk, path: string): MenuEntry[] {
  if (isPart(child, Item)) {
    return [rowEntry(child, walk, itemRow(child.props, walk.group, path))];
  }
  if (isPart(child, Submenu)) {
    return [rowEntry(child, walk, submenuRow(child.props, walk, path))];
  }
  if (isPart(child, Group)) {
    return [groupEntry(child.props, walk, path)];
  }
  return FACES.has(child.type) ? [{ kind: 'face', element: child }] : [];
}

function entriesOf(children: ReactNode, walk: Walk, path: string): MenuEntry[] {
  return directChildren(children)
    .filter((child) => isValidElement(child))
    .flatMap((child) => entryOf(child, walk, `${path}/${String(child.key)}`));
}

function levelOf(
  children: ReactNode,
  at: { label: string | undefined; path: string; choices: ChoiceSpec[] },
): MenuLevel {
  const walk: Walk = { rows: [], choices: at.choices, group: undefined };
  const entries = entriesOf(children, walk, at.path);
  const inset = walk.rows.some((row) => row.choice !== undefined);
  return { path: at.path, label: at.label, entries, rows: walk.rows, inset };
}

/** A menu as it was written: its entries and rows, each submenu's in turn, and
 *  every group anywhere in it that holds a choice, or the panel that says them
 *  once it is drawn. */
interface WrittenMenu {
  level: MenuLevel;
  choices: readonly ChoiceSpec[];
  panel: ReactNode;
}

/** Walks a menu once. */
function menuOf(children: ReactNode, label: string | undefined): WrittenMenu {
  const choices: ChoiceSpec[] = [];
  const level = levelOf(children, { label, path: 'menu', choices });
  return { level, choices, panel: partsOf(children, Panel)[0]?.props.children };
}

/** The first row the keys can land on, or the first row where none can. */
function firstEnabled(rows: readonly MenuRowSpec[]): number {
  return Math.max(
    0,
    rows.findIndex((row) => !row.disabled),
  );
}

/** The levels `rows` open one after the other from `root`, up to the first row
 *  that opens none, and the last of them. */
function levelsAlong(root: MenuLevel, rows: readonly number[]) {
  const levels = [root];
  let level = root;
  for (const row of rows) {
    const next = level.rows[row]?.submenu;
    if (!next) {
      break;
    }
    levels.push(next);
    level = next;
  }
  return { levels, level };
}

const runNow = (select: () => void) => select();

/** What picking a row that opens no submenu does: a radio closes the menu as
 *  any action does, a checkbox leaves it open, and the item's own `onSelect`
 *  runs last. */
function pickRow(
  row: MenuRowSpec,
  at: {
    choices: MenuChoices;
    dismiss: (reason: MenuDismissReason) => unknown;
    /** Runs the row's `onSelect`, at once where it is absent. */
    after?: (select: () => void) => void;
  },
): void {
  const choice = row.choice ? at.choices.get(row.choice.group) : undefined;
  if (!choice?.multiple) {
    at.dismiss('select');
  }
  if (choice && row.choice) {
    choice.pick(row.choice.value);
  }
  if (row.select) {
    (at.after ?? runNow)(row.select);
  }
}

export type { MenuEntry, MenuLevel, MenuRowSpec, RowEntry, WrittenMenu };
export { firstEnabled, isEntry, isHeader, isRule, levelsAlong, menuOf, pickRow };
