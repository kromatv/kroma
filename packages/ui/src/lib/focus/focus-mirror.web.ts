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

  /** Moves the document's focus to the control under the ring, so a screen reader announces it. A
   * move the pointer drove gives it back to the page, and a field with the caret keeps it. */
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

  function isMirrored(element: unknown): boolean {
    return element != null && element === mirrored;
  }

  /** For a surface that routes every key itself: the key arrives from the page, as it did before
   * the document's focus moved, and the control's own handling never runs. */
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
