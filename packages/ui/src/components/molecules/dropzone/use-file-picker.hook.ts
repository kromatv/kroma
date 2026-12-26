import { type KeyboardEvent, useRef } from 'react';

/** Opens the browser's file picker from an element of ours, on a click, Enter
 *  or Space. `input` is the hidden file field that owns the picker, unless
 *  `onBrowse` opens another one. */
export function useFilePicker({ inert, onBrowse }: { inert: boolean; onBrowse?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const browse = onBrowse ?? (() => input.current?.click());
  return {
    input,
    onClick: () => browse(),
    onKeyDown: (event: KeyboardEvent) => {
      if (!inert && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        browse();
      }
    },
  };
}
