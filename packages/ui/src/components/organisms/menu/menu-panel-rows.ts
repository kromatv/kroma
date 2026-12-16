import { createRef, type RefObject, useState } from 'react';
import type { View } from 'react-native';
import { webDocument } from '#ui/lib/dom/dom';
import type { MenuChoices } from './menu-choice';
import type { MenuDismissReason, MenuRowState } from './menu-context';
import { choiceState } from './menu-entries.component';
import { firstEnabled, type MenuRowSpec, pickRow } from './menu-tree';
import type { PanelLevels } from './use-panel-levels.hook';

/** What a pointer's panel needs to act on one of its rows. */
interface Firing {
  panel: PanelLevels;
  choices: MenuChoices;
  onDismiss: (reason: MenuDismissReason) => void;
  rowId: (depth: number, index: number) => string;
}

interface Hosts {
  at: (depth: number) => RefObject<View | null>;
  attach: (depth: number) => (node: View | null) => void;
}

function run({ panel, choices, onDismiss }: Firing, depth: number, index: number) {
  const row = panel.levels[depth]?.rows[index];
  if (!row || row.disabled) {
    return undefined;
  }
  if (!row.submenu) {
    pickRow(row, { choices, dismiss: onDismiss });
  }
  return row;
}

function pressRow(firing: Firing, depth: number, index: number): void {
  if (run(firing, depth, index)?.submenu) {
    firing.panel.open(depth, index, -1);
  }
}

/** Enter on a row: a submenu opens on its first row. A delegated row has no
 *  `select`: its link is what activation reaches, which a pointer has already
 *  done and the keyboard has to do here. */
function keyRow(firing: Firing, depth: number, index: number): void {
  const row: MenuRowSpec | undefined = run(firing, depth, index);
  if (row?.submenu) {
    firing.panel.open(depth, index, firstEnabled(row.submenu.rows));
  } else if (row && !row.select && !row.choice) {
    webDocument()?.getElementById(firing.rowId(depth, index))?.click();
  }
}

function hoverRow({ panel }: Firing, depth: number, index: number): void {
  const row = panel.levels[depth]?.rows[index];
  const opened = panel.activeAt(depth) === index && panel.deepest > depth;
  if (opened) {
    return;
  }
  if (row?.submenu && !row.disabled) {
    panel.open(depth, index, -1);
  } else {
    panel.highlight(depth, index);
  }
}

/** The row each open submenu hangs off, by the depth of the level it is on. */
function useHosts(): Hosts {
  const [held] = useState(() => new Map<number, RefObject<View | null>>());
  const at = (depth: number) => {
    const host = held.get(depth) ?? createRef<View>();
    held.set(depth, host);
    return host;
  };
  return {
    at,
    attach: (depth) => (node) => {
      at(depth).current = node;
    },
  };
}

/** Each row's state, by the depth of its level and its index there. */
function rowsOf({
  firing,
  keyed,
  hosts,
}: Readonly<{ firing: Firing; keyed: boolean; hosts: Hosts }>) {
  const { panel, choices, rowId } = firing;
  return (depth: number) =>
    (index: number): MenuRowState => {
      const level = panel.levels[depth] ?? panel.level;
      const row = level.rows[index];
      const active = panel.activeAt(depth) === index;
      const expanded = row?.submenu ? active && depth < panel.deepest : undefined;
      return {
        presentation: 'panel',
        nativeID: rowId(depth, index),
        active,
        keyed: keyed && depth === panel.deepest,
        inset: level.inset,
        choice: choiceState(row, choices),
        expanded,
        host: expanded ? hosts.attach(depth) : undefined,
        onHoverIn: () => hoverRow(firing, depth, index),
        fire: () => pressRow(firing, depth, index),
      };
    };
}

export type { Firing, Hosts };
export { keyRow, rowsOf, useHosts };
