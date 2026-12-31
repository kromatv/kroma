import { useState } from 'react';

/** What brings a scrolled pane back to its top once it holds another `answer`: `drawnFor`, the key
 *  to draw it under. A pane that stands at its top keeps its key, and what it drew. */
export function usePaneTop(answer: string) {
  const [pane, setPane] = useState({ answer, drawnFor: answer, isScrolled: false });
  if (pane.answer !== answer) {
    setPane({ answer, drawnFor: pane.isScrolled ? answer : pane.drawnFor, isScrolled: false });
  }
  const onScrolledChange = (isScrolled: boolean) => setPane((was) => ({ ...was, isScrolled }));
  return { drawnFor: pane.drawnFor, onScrolledChange };
}
