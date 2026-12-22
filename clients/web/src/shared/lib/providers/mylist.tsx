import type { MyListProps } from '@kromatv/app';
import type { SubjectId } from '@kromatv/client/media';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useMemo } from 'react';
import { type Marks, useViewerIds } from '#web/shared/lib/providers/use-viewer-ids.hook';

interface MyListValue {
  ready: boolean;
  ids: readonly SubjectId[];
  inList: (id: SubjectId) => boolean;
  toggle: (id: SubjectId) => void;
}

const MY_LIST: Marks = {
  load: (client) => client.playback.myList(),
  add: (client, id) => client.playback.addToList(id),
  remove: (client, id) => client.playback.removeFromList(id),
  joined: (ids, id) => [id, ...ids],
};

const MyListContext = createContext<MyListValue | null>(null);

/** Holds the titles the viewer keeps on "Ma liste", newest first, loaded once for the
 * title pages and the list page. */
export function MyListProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { ready, ids, add, remove } = useViewerIds(MY_LIST);

  const value = useMemo<MyListValue>(() => {
    const kept = new Set(ids);
    return {
      ready,
      ids,
      inList: (id) => kept.has(id),
      toggle: (id) => (kept.has(id) ? remove(id) : add(id)),
    };
  }, [ids, ready, add, remove]);

  return <MyListContext.Provider value={value}>{children}</MyListContext.Provider>;
}

/** Throws if used outside `<MyListProvider>`. */
export function useMyList(): MyListValue {
  return useRequiredContext(MyListContext, 'useMyList must be used within <MyListProvider>');
}

/** Draws its children told whether `id` is on the list, with the press that adds it or takes it off. */
export function MyListMark({ id, children }: Readonly<MyListProps>) {
  const { inList, toggle } = useMyList();
  return children({ inList: inList(id), toggle: () => toggle(id) });
}
