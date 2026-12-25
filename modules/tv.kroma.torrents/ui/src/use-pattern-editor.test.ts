// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePatternEditor } from './use-pattern-editor.hook';

function edited(pattern: string) {
  const onChange = vi.fn();
  const { result } = renderHook(() => usePatternEditor(pattern, onChange));
  return {
    onChange,
    now: () => result.current,
    insert: (token: string) => act(() => result.current.insert(token)),
    replace: (next: string) => act(() => result.current.replace(next)),
    select: (start: number, end: number) =>
      act(() => result.current.entry.onSelectionChange({ start, end })),
  };
}

describe('a pattern being edited', () => {
  it('takes a token at its end while no field said where the caret is', () => {
    const editor = edited('{title}');

    editor.insert('{year}');

    expect(editor.now().pattern).toBe('{title}{year}');
    expect(editor.onChange).toHaveBeenCalledExactlyOnceWith('{title}{year}');
  });

  it('puts a token in place of what is selected, and the caret after it', () => {
    const editor = edited('{title} old');
    editor.select(8, 11);

    editor.insert('{year}');

    expect(editor.now().pattern).toBe('{title} {year}');
    expect(editor.now().entry.selection).toEqual({ start: 14, end: 14 });
  });

  it('puts the next token after the last one', () => {
    const editor = edited('ab');
    editor.select(1, 1);

    editor.insert('{x}');
    editor.insert('{y}');

    expect(editor.now().pattern).toBe('a{x}{y}b');
  });

  it('leaves the caret to the field once it moved', () => {
    const editor = edited('ab');
    editor.insert('{x}');

    editor.select(1, 1);

    expect(editor.now().entry.selection).toBeUndefined();
  });

  it('goes back to its end once it is replaced', () => {
    const editor = edited('ab');
    editor.select(0, 0);

    editor.replace('cd');
    editor.insert('{x}');

    expect(editor.now().pattern).toBe('cd{x}');
  });
});
