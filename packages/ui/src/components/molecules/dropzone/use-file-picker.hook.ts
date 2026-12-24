import { type KeyboardEvent, useRef } from 'react';

/** Opens the browser's file picker from an element of ours, on a click, Enter
 *  or Space. `input` is the hidden file field that owns the picker. */
export function useFilePicker({ inert }: { inert: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const browse = () => input.current?.click();
  return {
    input,
    onClick: browse,
    onKeyDown: (event: KeyboardEvent) => {
      if (!inert && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        browse();
      }
    },
  };
}
