import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { webWindow } from '#ui/lib/dom/dom';

interface OutsidePressAt {
  within: RefObject<unknown> | undefined;
  listId: string;
  nested?: RefObject<ReadonlySet<string>>;
  onOutside: () => void;
}

interface PressScope {
  win: Window;
  within: RefObject<unknown>;
  popups: readonly string[];
}

function popupIds(listId: string, nested: RefObject<ReadonlySet<string>> | undefined): string[] {
  return [listId, ...(nested?.current ?? [])];
}

function landsOutside({ win, within, popups }: Readonly<PressScope>, target: EventTarget | null) {
  if (!(target instanceof Node)) {
    return false;
  }
  const holds = (node: unknown) => node instanceof Node && node.contains(target);
  return !popups.some((id) => holds(win.document.getElementById(id))) && !holds(within.current);
}

/**
 * Hears a press that lands outside a popup (found by its `listId`) and outside
 * the node it hangs off, and leaves every press to the page: a field under its
 * own suggestions takes its clicks as if the popup were not there. Browser
 * targets only. It answers whether it is listening, so a caller on a target
 * that cannot tell keeps a backdrop.
 */
export function useOutsidePress(at: OutsidePressAt): boolean {
  const win = webWindow();
  const { within, listId } = at;
  const live = useRef(at);
  useLayoutEffect(() => {
    live.current = at;
  });
  useEffect(() => {
    if (!win || !within) {
      return undefined;
    }
    const onDown = (event: Event) => {
      const popups = popupIds(listId, live.current.nested);
      if (landsOutside({ win, within, popups }, event.target)) {
        live.current.onOutside();
      }
    };
    win.addEventListener('pointerdown', onDown, true);
    return () => win.removeEventListener('pointerdown', onDown, true);
  }, [win, within, listId]);
  return win !== null && within !== undefined;
}
