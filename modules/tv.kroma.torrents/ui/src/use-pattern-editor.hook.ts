import { type RefObject, useRef, useState } from 'react';

interface PatternEditor {
  pattern: string;
  field: RefObject<HTMLInputElement | null>;
  write: (pattern: string) => void;
  insert: (token: string) => void;
}

function selectionOf(input: HTMLInputElement | null, pattern: string) {
  return {
    start: input?.selectionStart ?? pattern.length,
    end: input?.selectionEnd ?? pattern.length,
  };
}

function putCaret(input: HTMLInputElement | null, at: number): void {
  requestAnimationFrame(() => {
    input?.focus();
    input?.setSelectionRange(at, at);
  });
}

/** A naming pattern being edited in `field`: `write` replaces it, `insert` puts
 *  a token where the caret stands. Each edit goes to `onChange` as well. */
export function usePatternEditor(
  initial: string,
  onChange: (pattern: string) => void,
): PatternEditor {
  const [pattern, setPattern] = useState(initial);
  const field = useRef<HTMLInputElement>(null);

  const write = (next: string) => {
    setPattern(next);
    onChange(next);
  };

  const insert = (token: string) => {
    const { start, end } = selectionOf(field.current, pattern);
    write(pattern.slice(0, start) + token + pattern.slice(end));
    putCaret(field.current, start + token.length);
  };

  return { pattern, field, write, insert };
}
