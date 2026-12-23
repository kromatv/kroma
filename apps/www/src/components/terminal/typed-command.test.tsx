// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchByHand } from '#site/lib/watcher.fixture';
import { TypedCommand } from './typed-command.component';

const CODE = 'docker run \\\n  -d image';

const command = <TypedCommand title="Terminal" code={CODE} outcome="It runs" />;

const isDone = () => screen.getByText('It runs').closest('.code-outcome-true') !== null;

const seenIn = (container: HTMLElement) =>
  [...container.querySelectorAll('.code-line > :not(.opacity-0)')].map((word) => word.textContent);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('TypedCommand', () => {
  it('writes itself once it is in sight, and says what comes of it at the end', () => {
    const { enter } = watchByHand();
    const { container } = render(command);
    expect(seenIn(container).join('')).toBe('');
    expect(isDone()).toBe(false);

    act(() => enter());
    act(() => {
      vi.advanceTimersByTime(24 * 3);
    });
    expect(seenIn(container).join('')).toBe('docker');

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(seenIn(container).join('')).toBe('docker run \\  -d image');
    expect(isDone()).toBe(true);
    expect(container.querySelector('.code-caret')).toBeNull();
  });

  it('keeps the whole command in the page from the start', () => {
    watchByHand();

    const { container } = render(command);

    expect(container.querySelector('code')?.textContent).toBe(`${CODE}\n`);
  });

  it('is written already for a reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    watchByHand();

    const { container } = render(command);

    expect(seenIn(container).join('')).toContain('image');
    expect(isDone()).toBe(true);
  });
});
