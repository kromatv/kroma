import { useState } from 'react';

/** A list a page at a time. */
export interface Paged<Item> {
  shown: readonly Item[];
  page: number;
  pageCount: number;
  onPage: (next: number) => void;
}

/** The page of `items` a reader asked for, or the last one once the list got
 *  shorter than that. */
export function usePages<Item>(items: readonly Item[], perPage: number): Paged<Item> {
  const [asked, setAsked] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const page = Math.min(asked, pageCount);
  return {
    shown: items.slice((page - 1) * perPage, page * perPage),
    page,
    pageCount,
    onPage: setAsked,
  };
}
