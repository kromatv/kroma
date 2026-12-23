// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useNear } from './use-near.hook';
import { watchByHand } from './watcher.fixture';

function Section() {
  const { target, isNear } = useNear<HTMLOutputElement>();
  return <output ref={target}>{isNear ? 'near' : 'far'}</output>;
}

function Nothing() {
  const { isNear } = useNear();
  return <output>{isNear ? 'near' : 'far'}</output>;
}

const shown = () => screen.getByRole('status').textContent;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useNear', () => {
  it('follows the element as it comes near and goes away', () => {
    const { enter, leave } = watchByHand();
    render(<Section />);
    expect(shown()).toBe('far');

    act(() => enter());
    expect(shown()).toBe('near');

    act(() => leave());
    expect(shown()).toBe('far');
  });

  it('comes near sooner than it goes, so that it does not start again and again', () => {
    const { enter, leave } = watchByHand();
    render(<Section />);
    act(() => enter('75% 0px'));
    expect(shown()).toBe('far');

    act(() => enter('50% 0px'));
    act(() => leave('50% 0px'));
    expect(shown()).toBe('near');
    act(() => leave('75% 0px'));

    expect(shown()).toBe('far');
  });

  it('stays far while there is no element to follow', () => {
    watchByHand();

    render(<Nothing />);

    expect(shown()).toBe('far');
  });
});
