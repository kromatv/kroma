import { useRef, useState } from 'react';
import {
  appendCondition,
  draftConditions,
  neighbourOf,
  rowId,
  withCondition,
  withoutCondition,
} from './condition-draft';
import type { Condition } from './rules-schemas';

interface Host {
  focus: () => void;
  scrollIntoView?: (options: { block: 'nearest' }) => void;
}

/** The host of the button under the list, beside those of the rows. */
export const ADD_BUTTON = 'add';

export type ConditionRows = ReturnType<typeof useConditionRows>;

/** The conditions of a format under edit. Adding one keeps the add button in
 *  view, and removing one hands the focus to its neighbour. */
export function useConditionRows(conditions: readonly Condition[]) {
  const [rows, setRows] = useState(() => draftConditions(conditions));
  const minted = useRef(conditions.length);
  const { hostRef, afterPaint } = useHosts();

  const add = () => {
    minted.current += 1;
    const id = rowId(minted.current);
    setRows((was) => appendCondition(was, id, 'releaseTitle'));
    afterPaint(ADD_BUTTON, (button) => button.scrollIntoView?.({ block: 'nearest' }));
  };

  const remove = (id: string) => {
    setRows((was) => withoutCondition(was, id));
    afterPaint(neighbourOf(rows, id)?.id ?? ADD_BUTTON, (host) => host.focus());
  };

  const change = (id: string, next: Condition) => setRows((was) => withCondition(was, id, next));

  return { rows, hostRef, add, remove, change };
}

function useHosts() {
  const hosts = useRef(new Map<string, Host>());

  const hostRef = (id: string) => (host: Host | null) => {
    if (host) {
      hosts.current.set(id, host);
    } else {
      hosts.current.delete(id);
    }
  };

  const afterPaint = (id: string, act: (host: Host) => void) =>
    requestAnimationFrame(() => {
      const host = hosts.current.get(id);
      if (host) {
        act(host);
      }
    });

  return { hostRef, afterPaint };
}
