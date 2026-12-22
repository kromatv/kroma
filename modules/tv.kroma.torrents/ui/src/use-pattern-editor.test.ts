// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePatternEditor } from './use-pattern-editor.hook';

describe('a pattern being edited', () => {
  it('takes a token at its end while no field shows it', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => usePatternEditor('{title}', onChange));

    act(() => result.current.insert('{year}'));

    expect(result.current.pattern).toBe('{title}{year}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('{title}{year}');
  });

  it('puts a token in place of what is selected, and the caret after it', async () => {
    const input = document.createElement('input');
    input.value = '{title} old';
    input.setSelectionRange(8, 11);
    const { result } = renderHook(() => usePatternEditor('{title} old', vi.fn()));
    result.current.field.current = input;

    act(() => result.current.insert('{year}'));
    input.value = result.current.pattern;

    expect(result.current.pattern).toBe('{title} {year}');
    await vi.waitFor(() => expect(input.selectionStart).toBe(14));
  });
});
