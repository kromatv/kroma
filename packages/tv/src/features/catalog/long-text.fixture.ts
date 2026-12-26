import { layout } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';

const HIDDEN = '[aria-hidden="true"]';

/** A text of the page, without the unseen copy a held text is measured on. */
export const seenText = (text: string | RegExp) => screen.getByText(text, { ignore: HIDDEN });

/** Lays a held text out as one its lines cut. */
export function cutText(text: string) {
  const copies = screen.getAllByText(text);
  for (const copy of copies) {
    layout(copy, { width: 900, height: copy.matches(HIDDEN) ? 300 : 90 });
  }
}
