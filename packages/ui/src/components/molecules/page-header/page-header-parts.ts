import { Children, isValidElement, type ReactNode } from 'react';

// Parts are matched by a tag, not by function identity: a hot reload swaps this
// module for a new one while the pages that built the elements still hold the
// old functions, and an identity check then sorts every part into the title
// column. `Symbol.for` is looked up in the global registry, so both copies
// agree.
const PART = Symbol.for('kroma.pageHeader.part');

const PARTS = ['back', 'title', 'actions'] as const;

type Part = (typeof PARTS)[number];

/** What a header was given, by the place it takes. `over` and `under` are the
 *  children no part claims, before and after the title. */
export type HeaderParts = Record<Part | 'over' | 'under', ReactNode[]>;

/** Marks a component as the part a header sorts it into. */
export function tag<T extends object>(component: T, part: Part): T {
  return Object.assign(component, { [PART]: part });
}

function partOf(child: ReactNode): Part | null {
  if (!isValidElement(child) || typeof child.type !== 'function') {
    return null;
  }
  const tagged: unknown = Reflect.get(child.type, PART);
  return PARTS.find((part) => part === tagged) ?? null;
}

/** Sorts a header's direct children into their places. A header with no title
 *  of its own opens with whatever stands in for one. */
export function headerParts(children: ReactNode): HeaderParts {
  const parts: HeaderParts = { back: [], over: [], title: [], under: [], actions: [] };
  for (const child of Children.toArray(children)) {
    const loose = parts.title.length > 0 ? 'under' : 'over';
    parts[partOf(child) ?? loose].push(child);
  }
  return parts.title.length > 0 ? parts : { ...parts, over: [], title: parts.over };
}
