import { Children, createContext, type ReactNode, useContext, useEffect } from 'react';

/** Told the title a `PageHeader` draws, for a shell whose own bar repeats it
 *  once the page has scrolled past. */
export const PageTitleContext = createContext<((title: string) => void) | null>(null);

const isWord = (child: ReactNode) => typeof child === 'string' || typeof child === 'number';

export function useTellTitle(children: ReactNode): void {
  const tell = useContext(PageTitleContext);
  const title = Children.toArray(children).filter(isWord).join('');
  useEffect(() => tell?.(title), [tell, title]);
}
