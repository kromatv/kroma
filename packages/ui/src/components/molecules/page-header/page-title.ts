import { createContext } from 'react';

/** Told the title a `PageHeader` draws, for a shell whose own bar repeats it
 *  once the page has scrolled past. */
export const PageTitleContext = createContext<((title: string) => void) | null>(null);
