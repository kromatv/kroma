// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useOnScreen } from './use-on-screen.hook';
import { watchByHand } from './watcher.fixture';

function Section() {
  const target = useRef<HTMLOutputElement>(null);
  return <output ref={target}>{useOnScreen(target) ? 'on screen' : 'away'}</output>;
}

function Nothing() {
  const target = useRef<HTMLElement>(null);
  return <output>{useOnScreen(target) ? 'on screen' : 'away'}</output>;
}

const shown = () => screen.getByRole('status').textContent;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useOnScreen', () => {
  it('follows the element as it comes on screen and leaves it', () => {
    const { enter, leave } = watchByHand();
    render(<Section />);
    expect(shown()).toBe('away');

    act(() => enter());
    expect(shown()).toBe('on screen');

    act(() => leave());
    expect(shown()).toBe('away');
  });

  it('stays away while there is no element to follow', () => {
    watchByHand();

    render(<Nothing />);

    expect(shown()).toBe('away');
  });
});
