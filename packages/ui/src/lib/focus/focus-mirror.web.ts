import { holdsCaret } from '../dom/dom';
import { focusInPlace, readsPreventScroll } from './focus-in-place';

function isElement(view: unknown): view is HTMLElement {
  return typeof HTMLElement !== 'undefined' && view instanceof HTMLElement;
}

const isFocused = (element: HTMLElement) => element.ownerDocument.activeElement === element;

type LegacyKeys = { keyCode: number; which: number };

function copyOf(event: KeyboardEvent): KeyboardEvent {
  const copy = new KeyboardEvent(event.type, {
    key: event.key,
    code: event.code,
    location: event.location,
    repeat: event.repeat,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    metaKey: event.metaKey,
    bubbles: true,
    cancelable: true,
  });
  const legacy = event as LegacyKeys;
  Object.defineProperty(copy, 'keyCode', { value: legacy.keyCode });
  Object.defineProperty(copy, 'which', { value: legacy.which });
  return copy;
}

export function createFocusMirror(pointerDriving: () => boolean) {
  let mirrored: HTMLElement | null = null;
  let keepsScroll: boolean | undefined;

  function focusWhereItIs(element: HTMLElement): void {
    keepsScroll ??= readsPreventScroll(element.ownerDocument);
    if (keepsScroll) {
      element.focus({ preventScroll: true });
      return;
    }
    focusInPlace(element);
  }

  function letGo(): void {
    const held = mirrored;
    mirrored = null;
    if (held && isFocused(held)) {
      held.blur();
    }
  }

  /**
   * Hands the document's focus to the control the navigator just focused, so a
   * screen reader announces what the ring is on. A move the pointer drove gives
   * the focus back to the page instead, and a field holding the caret keeps it.
   */
  function mirrorFocus(view: unknown): void {
    if (!isElement(view)) {
      return;
    }
    if (pointerDriving()) {
      letGo();
      return;
    }
    const active = view.ownerDocument.activeElement;
    if (holdsCaret(active)) {
      return;
    }
    if (active !== view) {
      if (view.tabIndex < 0) {
        view.setAttribute('tabindex', '-1');
      }
      focusWhereItIs(view);
    }
    mirrored = view;
  }

  /** Whether `element` is the control the navigator handed the document's focus to. */
  function isMirrored(element: unknown): boolean {
    return element != null && element === mirrored;
  }

  /**
   * Delivers `event`, a key pressed on the control the document's focus was handed
   * to, from the page instead, where it arrived before the focus moved. For a
   * surface that routes every key itself: the control's own key handling never
   * runs, and the routing stays the one it was.
   */
  function redeliverKey(event: KeyboardEvent): void {
    const target = event.target;
    if (!isElement(target) || target !== mirrored) {
      return;
    }
    event.stopImmediatePropagation();
    if (!target.ownerDocument.body.dispatchEvent(copyOf(event))) {
      event.preventDefault();
    }
  }

  return { mirrorFocus, isMirrored, redeliverKey };
}
