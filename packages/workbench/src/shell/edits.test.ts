// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type Story, story } from '../story/story';
import { useEdits } from './edits.hook';

const declared = (name: string, args: Record<string, unknown>): Story =>
  story({ name, group: 'Actions', args, render: () => null });

const BUTTON = declared('Button', { label: 'Play', tone: 'neutral' });
const CHIP = declared('Chip', { label: 'HDR' });

function editing(start: Story | undefined) {
  return renderHook(({ open }) => useEdits(open, open?.id ?? 'pending'), {
    initialProps: { open: start },
  });
}

describe('useEdits', () => {
  it('starts from the args the story declares', () => {
    const { result } = editing(BUTTON);

    expect(result.current.args).toEqual({ label: 'Play', tone: 'neutral' });
  });

  it('has no args while the story is still loading', () => {
    const { result } = editing(undefined);

    expect(result.current.args).toEqual({});
  });

  it('lays every change over the story’s own args', () => {
    const { result } = editing(BUTTON);

    act(() => result.current.change('label', 'Pause'));
    act(() => result.current.change('tone', 'danger'));

    expect(result.current.args).toEqual({ label: 'Pause', tone: 'danger' });
  });

  it('keeps each story’s changes apart', () => {
    const { result, rerender } = editing(BUTTON);
    act(() => result.current.change('label', 'Pause'));

    rerender({ open: CHIP });
    expect(result.current.args).toEqual({ label: 'HDR' });

    rerender({ open: BUTTON });
    expect(result.current.args).toEqual({ label: 'Pause', tone: 'neutral' });
  });

  it('forgets the open story’s changes alone on a reset', () => {
    const { result, rerender } = editing(CHIP);
    act(() => result.current.change('label', '4K'));
    rerender({ open: BUTTON });
    act(() => result.current.change('label', 'Pause'));

    act(() => result.current.reset());
    expect(result.current.args).toEqual({ label: 'Play', tone: 'neutral' });

    rerender({ open: CHIP });
    expect(result.current.args).toEqual({ label: '4K' });
  });
});
