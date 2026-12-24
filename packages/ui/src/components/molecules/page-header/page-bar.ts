import { createContext } from 'react';

/** The bar a shell draws over a page, as the page's `PageHeader` speaks to it. */
export interface PageBar {
  /** Told the words of the page's title. */
  name: (title: string) => void;
  /** Where the title stands: in the `bar`, and the header leaves it out, or in
   *  the `page`, for a bar that repeats it once the page has scrolled past. */
  title: 'bar' | 'page';
}

/** The {@link PageBar} over the page being drawn, null where there is none. */
export const PageBarContext = createContext<PageBar | null>(null);
