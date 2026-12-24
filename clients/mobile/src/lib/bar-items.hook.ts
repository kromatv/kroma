import type { PageBar, PageBarEntry, PageBarItem } from '@kromatv/ui/kit';
import { useCallback, useRef, useState } from 'react';

type Given = Map<string, PageBarItem>;

const sameFaces = (one: readonly PageBarItem[], other: readonly PageBarItem[]) =>
  JSON.stringify(one) === JSON.stringify(other);

function liveItem(given: Given, id: string, item: PageBarItem): PageBarItem {
  const press = (pick: (now: PageBarItem) => PageBarEntry | undefined) => () => {
    const now = given.get(id);
    const pressed = now && pick(now);
    pressed?.onPress?.();
  };
  const lineOf = (line: PageBarEntry, at: number) => ({
    ...line,
    onPress: press((now) => now.menu?.[at]),
  });
  return { ...item, menu: item.menu?.map(lineOf), onPress: press((now) => now) };
}

interface BarItemsHeld {
  hold: PageBar['hold'];
  items: readonly PageBarItem[];
}

/** The controls a page gives the bar over it. `items` changes only when a
 *  control would look different, and a press always runs what the page last
 *  gave for it. */
export function useBarItems(): BarItemsHeld {
  const given = useRef<Given>(new Map());
  const [items, setItems] = useState<readonly PageBarItem[]>([]);

  const hold = useCallback<PageBar['hold']>((id, item) => {
    if (item) {
      given.current.set(id, item);
    } else {
      given.current.delete(id);
    }
    const next = [...given.current].map(([key, one]) => liveItem(given.current, key, one));
    setItems((before) => (sameFaces(before, next) ? before : next));
  }, []);

  return { hold, items };
}
