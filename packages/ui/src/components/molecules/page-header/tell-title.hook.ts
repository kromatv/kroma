import { Children, type ReactNode, useContext, useEffect } from 'react';
import { PageTitleContext } from './page-title';

const isWord = (child: ReactNode) => typeof child === 'string' || typeof child === 'number';

export function useTellTitle(children: ReactNode): void {
  const tell = useContext(PageTitleContext);
  const title = Children.toArray(children).filter(isWord).join('');
  useEffect(() => tell?.(title), [tell, title]);
}
