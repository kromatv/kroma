import { type RefObject, useRef, useState } from 'react';
import type { TextInput } from 'react-native';

interface Selection {
  start: number;
  end: number;
}

/** What the field showing the pattern is given. */
export interface PatternEntry {
  entryRef: RefObject<TextInput | null>;
  selection: Selection | undefined;
  onSelectionChange: (selection: Selection) => void;
}

interface PatternEditor {
  pattern: string;
  entry: PatternEntry;
  write: (pattern: string) => void;
  replace: (pattern: string) => void;
  insert: (token: string) => void;
}

const AT_END: Selection = { start: Infinity, end: Infinity };

function useCaret() {
  const entryRef = useRef<TextInput>(null);
  const selected = useRef(AT_END);
  const [selection, setSelection] = useState<Selection>();

  const onSelectionChange = (next: Selection) => {
    selected.current = next;
    setSelection(undefined);
  };

  const putAt = (at: number) => {
    selected.current = { start: at, end: at };
    setSelection(selected.current);
    entryRef.current?.focus();
  };

  const letGo = () => {
    selected.current = AT_END;
  };

  return { entry: { entryRef, selection, onSelectionChange }, selected, putAt, letGo };
}

/** A naming pattern being edited: `write` takes what is typed in the field
 *  given `entry`, `replace` swaps the whole of it, `insert` puts a token where
 *  the caret stands. Each edit goes to `onChange` as well. */
export function usePatternEditor(
  initial: string,
  onChange: (pattern: string) => void,
): PatternEditor {
  const [pattern, setPattern] = useState(initial);
  const { entry, selected, putAt, letGo } = useCaret();

  const write = (next: string) => {
    setPattern(next);
    onChange(next);
  };

  const replace = (next: string) => {
    letGo();
    write(next);
  };

  const insert = (token: string) => {
    const { start, end } = selected.current;
    const before = pattern.slice(0, start) + token;
    write(before + pattern.slice(end));
    putAt(before.length);
  };

  return { pattern, entry, write, replace, insert };
}
