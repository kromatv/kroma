import { declared, layout } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';

/** What scrolls the page that holds `text`. */
export function scrollerOf(text: string): Element {
  for (let at = screen.getByText(text).parentElement; at; at = at.parentElement) {
    if (declared(at, 'overflow-y') === 'auto') {
      return at;
    }
  }
  throw new Error(`nothing scrolls "${text}"`);
}

/** Scrolls the page that holds `text` as a wheel does, on a screen that shows a third of it. */
export async function scrollByHand(text: string, offset: number) {
  const scroller = scrollerOf(text);
  const content = scroller.firstElementChild;
  if (!content) {
    throw new Error('the page is empty');
  }
  layout(scroller, { height: 1000 });
  layout(content, { height: 3000 });
  await act(async () => {
    fireEvent.scroll(scroller, { target: { scrollTop: offset } });
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}
