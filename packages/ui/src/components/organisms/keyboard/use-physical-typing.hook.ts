import { useEffect, useEffectEvent, useRef } from 'react';
import { webWindow } from '#ui/lib/dom/dom';
import { useHardwareKeys } from '#ui/lib/focus/focus-remote.hook';

const isTyped = (key: string) => key === 'Backspace' || key.length === 1;

const isField = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

const isShortcut = (event: KeyboardEvent) =>
  event.ctrlKey || event.metaKey || event.altKey || event.isComposing;

function usePageKeys(onKey: ((key: string) => void) | undefined) {
  const heard = useEffectEvent((key: string) => onKey?.(key));
  const listening = onKey !== undefined;
  useEffect(() => {
    const w = listening ? webWindow() : null;
    if (!w) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyped(event.key) && !isShortcut(event) && !isField(event.target)) {
        event.preventDefault();
        heard(event.key);
      }
    };
    w.addEventListener('keydown', onKeyDown);
    return () => w.removeEventListener('keydown', onKeyDown);
  }, [listening]);
}

/** Types into `value` from a hardware keyboard. Typing wins over D-pad
 *  activation there: Space types a space rather than pressing the focused key.
 *  `physicalKeyboard` is for a browser and never for a TV shell; a text field on
 *  the page keeps its own keys. */
function usePhysicalTyping(
  value: string,
  onValueChange: (next: string) => void,
  physicalKeyboard: boolean,
) {
  const typed = useRef(value);
  useEffect(() => {
    typed.current = value;
  }, [value]);
  const type = (key: string) => {
    if (isTyped(key)) {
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
