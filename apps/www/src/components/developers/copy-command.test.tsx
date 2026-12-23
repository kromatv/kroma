// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CopyCommand } from './copy-command.component';

const drawn = () => screen.getByRole('button').querySelector('svg')?.outerHTML;

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('CopyCommand', () => {
  it('copies the command, says so with its icon, then forgets it', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<CopyCommand />);
    const before = drawn();

    fireEvent.click(screen.getByRole('button'));
    await act(async () => undefined);

    expect(writeText).toHaveBeenCalledWith('bunx @kromatv/sdk create');
    expect(drawn()).not.toBe(before);

    act(() => {
      vi.runAllTimers();
    });

    expect(drawn()).toBe(before);
  });

  it('stays as it is where the browser has no clipboard', () => {
    render(<CopyCommand />);
    const before = drawn();

    fireEvent.click(screen.getByRole('button'));

    expect(drawn()).toBe(before);
  });
});
