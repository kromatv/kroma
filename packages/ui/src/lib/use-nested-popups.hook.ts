import { createContext, useCallback, useContext, useEffect, useRef } from 'react';

type Nest = (listId: string) => () => void;

/** Where a popup tells the popup it was opened from that it is inside it. */
export const PopupNest = createContext<Nest | null>(null);

/**
 * The popups opened from inside the popup `listId` names, however deep, which a
 * press may land in without leaving it: a select's options open from a
 * popover. The popup hands `nest` to what it holds through {@link PopupNest}.
 */
export function useNestedPopups(listId: string) {
  const parent = useContext(PopupNest);
  const ids = useRef(new Set<string>());
  useEffect(() => parent?.(listId), [parent, listId]);
  const nest = useCallback<Nest>(
    (id) => {
      ids.current.add(id);
      const lifted = parent?.(id);
      return () => {
        ids.current.delete(id);
        lifted?.();
      };
    },
    [parent],
  );
  return { ids, nest };
}
