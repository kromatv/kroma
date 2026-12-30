import { type RefObject, useEffect, useEffectEvent, useRef } from 'react';
import { webWindow } from '#ui/lib/dom/dom';
import { useHardwareKeys } from '#ui/lib/focus/focus-remote.hook';
import { useCapturedKeys } from '#ui/lib/keys/captured-keys.hook';

const isTyped = (key: string) => key === 'Backspace' || key.length === 1;

const isField = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

const isShortcut = (event: KeyboardEvent) =>
  event.ctrlKey || event.metaKey || event.altKey || event.isComposing;

const isMove = (key: string) => key === 'Tab' || key.startsWith('Arrow');

const isTyping = (event: KeyboardEvent) =>
  isTyped(event.key) && !isShortcut(event) && !isField(event.target);

function swallow(event: KeyboardEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function useEnterAfter(typingRef: RefObject<boolean>, onKey: ((key: string) => void) | undefined) {
  useCapturedKeys(
    (event) => {
      typingRef.current &&= !isMove(event.key) && !isField(event.target);
      if (typingRef.current && event.key === 'Enter') {
        swallow(event);
        typingRef.current = false;
        onKey?.('Enter');
      }
    },
    { listening: onKey !== undefined },
  );
}

function usePageKeys(onKey: ((key: string) => void) | undefined) {
  const typing = useRef(false);
  const heard = useEffectEvent((key: string) => {
    typing.current = true;
    onKey?.(key);
  });
  const listening = onKey !== undefined;
  useEffect(() => {
    const w = listening ? webWindow() : null;
    if (!w) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event)) {
        event.preventDefault();
        heard(event.key);
      }
    };
    w.addEventListener('keydown', onKeyDown);
    return () => w.removeEventListener('keydown', onKeyDown);
  }, [listening]);
  useEnterAfter(typing, onKey);
}

interface PhysicalTyping {
  value: string;
  onValueChange: (next: string) => void;
  /** Enter, once the keyboard has typed. */
  onSubmit?: () => void;
  /** For a browser and never for a TV shell. */
  physicalKeyboard: boolean;
}

/** Types into `value` from a hardware keyboard. Typing wins over D-pad activation there: Space
 *  types a space and Enter submits, rather than pressing the focused key. A text field on the page
 *  keeps its own keys. */
function usePhysicalTyping({ value, onValueChange, onSubmit, physicalKeyboard }: PhysicalTyping) {
  const typed = useRef(value);
  useEffect(() => {
    typed.current = value;
  }, [value]);
  const type = (key: string) => {
    if (key === 'Enter') {
      onSubmit?.();
    } else if (isTyped(key)) {
      typed.current = key === 'Backspace' ? typed.current.slice(0, -1) : typed.current + key;
      onValueChange(typed.current);
    }
  };
  usePageKeys(physicalKeyboard ? type : undefined);
  // A television and a computer's own app have no document: what a keyboard types there comes from
  // the remote bridge, which is silent in a browser.
  useHardwareKeys(type);
}

export { usePhysicalTyping };
