// react-native-web's <Modal> closes on Escape's keyup, so a popover that closed on the keydown
// swallows the keyup, or the dialog underneath closes too.

import { webDocument } from '#ui/lib/dom/dom';

export function armEscapeGuard(): void {
  const doc = webDocument();
  if (!doc) {
    return;
  }
  const swallow = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') {
      return;
    }
    event.stopImmediatePropagation();
    doc.removeEventListener('keyup', swallow, true);
  };
  doc.addEventListener('keyup', swallow, true);
  // A press abandoned when the window lost focus must not eat a later one.
  setTimeout(() => doc.removeEventListener('keyup', swallow, true), 1000);
}
