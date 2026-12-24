import { Children, type ReactNode, use, useId, useLayoutEffect } from 'react';
import { PageBarContext, type PageBarItem } from './page-bar';

const isWord = (child: ReactNode) => typeof child === 'string' || typeof child === 'number';

/** Whether the bar over the page holds the page's title and its controls. */
export function useTitleInBar(): boolean {
  return use(PageBarContext)?.title === 'bar';
}

export function useNameBar(children: ReactNode): void {
  const name = use(PageBarContext)?.name;
  const title = Children.toArray(children).filter(isWord).join('');
  useLayoutEffect(() => name?.(title), [name, title]);
}

/** Gives `item` to the bar over the page. True where that bar holds it, and
 *  the control then draws nothing in the page. */
export function useInPageBar(item: PageBarItem): boolean {
  const id = useId();
  const bar = use(PageBarContext);
  const hold = bar?.title === 'bar' ? bar.hold : undefined;
  useLayoutEffect(() => hold?.(id, item));
  useLayoutEffect(() => () => hold?.(id, null), [hold, id]);
  return hold !== undefined;
}
