import {
  isValidElement,
  type JSXElementConstructor,
  type ReactElement,
  type ReactNode,
} from 'react';
import { directChildren, partsOf } from '#ui/lib/parts/parts';
import { Group, GroupLabel, type SelectGroupProps, Separator } from './select-group.component';
import { Item, type SelectItemProps } from './select-item';

type SelectEntry =
  | { kind: 'row'; element: ReactElement<SelectItemProps>; row: number }
  | { kind: 'group'; key: string; labelled: boolean; entries: readonly SelectEntry[] }
  | { kind: 'face'; element: ReactElement };

/** A Root's options as written: its entries, and every item in order, each
 *  entry's `row` its index there. */
interface SelectTree {
  entries: readonly SelectEntry[];
  items: readonly ReactElement<SelectItemProps>[];
}

const FACES: ReadonlySet<unknown> = new Set([GroupLabel, Separator]);
const ENTRIES: ReadonlySet<unknown> = new Set([Item, Group, ...FACES]);

function isPart<P>(node: ReactElement, part: JSXElementConstructor<P>): node is ReactElement<P> {
  return node.type === part;
}

/** Whether a Root's child belongs in the open options rather than in place. */
function isEntry(node: ReactNode): boolean {
  return isValidElement(node) && ENTRIES.has(node.type);
}

function innerEntryOf(child: ReactElement, items: ReactElement<SelectItemProps>[]): SelectEntry[] {
  if (isPart(child, Item)) {
    items.push(child);
    return [{ kind: 'row', element: child, row: items.length - 1 }];
  }
  return FACES.has(child.type) ? [{ kind: 'face', element: child }] : [];
}

function groupEntry(
  child: ReactElement<SelectGroupProps>,
  items: ReactElement<SelectItemProps>[],
): SelectEntry {
  const { children } = child.props;
  return {
    kind: 'group',
    key: String(child.key),
    labelled: partsOf(children, GroupLabel).length > 0,
    entries: elementsOf(children).flatMap((inner) => innerEntryOf(inner, items)),
  };
}

function elementsOf(children: ReactNode): ReactElement[] {
  return directChildren(children).filter((child) => isValidElement(child));
}

/** Walks a Root's children once: its items, in and out of groups, and the
 *  entries the options draw them as. A group inside a group is not walked. */
function selectTreeOf(children: ReactNode): SelectTree {
  const items: ReactElement<SelectItemProps>[] = [];
  const entries = elementsOf(children).flatMap((child) =>
    isPart(child, Group) ? [groupEntry(child, items)] : innerEntryOf(child, items),
  );
  return { entries, items };
}

export type { SelectEntry, SelectTree };
export { isEntry, selectTreeOf };
