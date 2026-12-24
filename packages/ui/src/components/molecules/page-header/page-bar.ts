import { createContext } from 'react';
import type { IconName } from '#ui/components/atoms/icon';

/** One line of the menu a {@link PageBarItem} opens. */
export interface PageBarEntry {
  label: string;
  icon?: IconName;
  disabled?: boolean;
  onPress?: () => void;
}

/** A control a page gives the bar over it. */
export interface PageBarItem extends PageBarEntry {
  icon: IconName;
  loading?: boolean;
  /** What it opens, for a control that is a menu. */
  menu?: readonly PageBarEntry[];
}

/** The bar a shell draws over a page, as the page speaks to it. */
export interface PageBar {
  /** Told the words of the page's title. */
  name: (title: string) => void;
  /** Where the title stands: in the `bar`, and the header leaves it out, or in
   *  the `page`, for a bar that repeats it once the page has scrolled past. */
  title: 'bar' | 'page';
  /** Given each control of the page at every render, in the page's order, and
   *  null once it has left. Only a bar that holds the title is given any. */
  hold: (id: string, item: PageBarItem | null) => void;
}

/** The {@link PageBar} over the page being drawn, null where there is none. */
export const PageBarContext = createContext<PageBar | null>(null);
