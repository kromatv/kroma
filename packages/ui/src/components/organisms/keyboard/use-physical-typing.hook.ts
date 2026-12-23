import { useEffect, useEffectEvent } from 'react';
import { webWindow } from '#ui/lib/dom/dom';
import { useHardwareKeys } from '#ui/lib/focus/focus-remote.hook';

const isTyped = (key: string) => key === 'Backspace' || key.length === 1;

const isField = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

const isShortcut = (event: KeyboardEvent) =>
  event.ctrlKey || event.metaKey || event.altKey || event.isComposing;

/** Types into `value` from a hardware keyboard. Typing wins over D-pad
 *  activation there: Space types a space rather than pressing the focused key.
 *  `physicalKeyboard` is for a browser and never for a TV shell; a text field on
 *  the page keeps its own keys. */
function usePhysicalTyping(
  value: string,
  onValueChange: (next: string) => void,
  physicalKeyboard: boolean,
) {
  const type = useEffectEvent((key: string) => {
    if (isTyped(key)) {
      onValueChange(key === 'Backspace' ? value.slice(0, -1) : value + key);
    }
  });

  useEffect(() => {
    const w = physicalKeyboard ? webWindow() : null;
    if (!w) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (isTyped(event.key) && !isShortcut(event) && !isField(event.target)) {
        event.preventDefault();
        type(event.key);
      }
    };
    w.addEventListener('keydown', onKey);
    return () => w.removeEventListener('keydown', onKey);
  }, [physicalKeyboard]);

  // A television has no document to listen to: a Bluetooth keyboard's characters
  // come from the remote bridge, which is silent in a browser.
  useHardwareKeys(type);
}

export { usePhysicalTyping };
