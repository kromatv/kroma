import { Children, type ReactNode, use, useLayoutEffect } from 'react';
import { PageBarContext } from './page-bar';

const isWord = (child: ReactNode) => typeof child === 'string' || typeof child === 'number';

export function useTitleInBar(): boolean {
  return use(PageBarContext)?.title === 'bar';
}

export function useNameBar(children: ReactNode): void {
  const name = use(PageBarContext)?.name;
  const title = Children.toArray(children).filter(isWord).join('');
  useLayoutEffect(() => name?.(title), [name, title]);
}
