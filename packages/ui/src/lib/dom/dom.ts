// Asks if there is a document: an unguarded `document` is a ReferenceError on a television, which
// React Native turns into SIGABRT.

import { directionOf } from '@kromatv/i18n';

/** The DOM document, or null on a target that has none. */
export function webDocument(): Document | null {
  return typeof document === 'undefined' ? null : document;
}

/**
 * The DOM window, or null on a target that has none.
 *
 * `typeof window === 'undefined'` is the guard most reach for, and it is WRONG
 * here: React Native defines `window` as an alias of `global`, so the check
 * passes and `window.addEventListener` throws as "not a function" instead of
 * being absent. This asks the question that actually separates the two
 * worlds: does this window carry the DOM event API?
 */
export function webWindow(): Window | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const w = window as Partial<Window>;
  return typeof w.addEventListener === 'function' ? window : null;
}

/** Marks the page as written in `tag`: `<html lang>` takes the tag and
 *  `<html dir>` its writing direction. Does nothing where there is no document. */
export function setDocumentLanguage(tag: string): void {
  const root = webDocument()?.documentElement;
  if (!root) {
    return;
  }
  root.lang = tag;
  root.dir = directionOf(tag);
}

/** Tells whether `share` of an element, from 0 to 1, is in the window: at once,
 *  and as it changes until the returned call. An engine that cannot say never
 *  tells. */
export function watchSight(
  element: Element,
  share: number,
  told: (inSight: boolean) => void,
): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    return () => undefined;
  }
  const watch = new IntersectionObserver(
    (entries) => told(entries.some((entry) => entry.intersectionRatio >= share)),
    { threshold: share },
  );
  watch.observe(element);
  return () => watch.disconnect();
}

const CARET_TAGS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Whether `element` is a form field or an editable region: where the keys
 *  belong to a caret, so nothing may take the focus from it. */
export function holdsCaret(element: Element | null | undefined): boolean {
  return (
    element != null &&
    (CARET_TAGS.has(element.tagName) ||
      ('isContentEditable' in element && element.isContentEditable === true))
  );
}
