import { type RefObject, useEffect, useEffectEvent } from 'react';
import type { View } from 'react-native';
import { holdsCaret, webDocument } from '#ui/lib/dom/dom';

type Inside = (node: unknown) => boolean;

const MODAL = '[aria-modal="true"]';

function isElement(node: unknown): node is HTMLElement {
  return typeof HTMLElement !== 'undefined' && node instanceof HTMLElement;
}

const isEscapeTaken = (page: Document) =>
  holdsCaret(page.activeElement) || page.querySelector(MODAL) !== null;

function onFreeEscape(page: Document, run: () => void): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !isEscapeTaken(page)) {
      event.preventDefault();
      run();
    }
  };
  page.addEventListener('keydown', onKey);
  return () => page.removeEventListener('keydown', onKey);
}

function isFocusLost(page: Document, inside: Inside): boolean {
  const at = page.activeElement;
  return at === null || at === page.body || inside(at);
}

function focusAgain(origin: Element | null): void {
  if (isElement(origin) && origin.isConnected) {
    origin.focus();
  }
}

function rememberOrigin(page: Document, inside: Inside): () => void {
  let origin = inside(page.activeElement) ? null : page.activeElement;
  const onFocus = ({ target }: FocusEvent) => {
    if (isElement(target) && !inside(target)) {
      origin = target;
    }
  };
  page.addEventListener('focusin', onFocus);
  return () => {
    page.removeEventListener('focusin', onFocus);
    if (isFocusLost(page, inside)) {
      focusAgain(origin);
    }
  };
}

/**
 * While `active`, Escape anywhere on the page clears the selection, unless a
 * caret, a modal or a popup nearer the focus has claimed the key. When the bar
 * leaves with the focus inside it, the focus goes back to the element it came
 * from. Browser targets only; elsewhere the Clear part is the way out.
 */
export function useSelectionKeys(
  active: boolean,
  bar: RefObject<View | null>,
  onClear: () => void,
): void {
  const clear = useEffectEvent(onClear);
  useEffect(() => {
    const page = webDocument();
    if (!page || !active) {
      return undefined;
    }
    const inside = (node: unknown) => {
      const box: unknown = bar.current;
      return isElement(box) && node instanceof Node && box.contains(node);
    };
    const forget = onFreeEscape(page, () => clear());
    const giveBack = rememberOrigin(page, inside);
    return () => {
      forget();
      giveBack();
    };
  }, [active, bar]);
}
