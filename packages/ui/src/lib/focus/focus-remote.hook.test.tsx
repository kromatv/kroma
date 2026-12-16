// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRemoteBridge } from './focus-remote.hook';
import { PerfProvider, usePerfSampler } from '../perf/perf-provider.component';

afterEach(cleanup);

function bridge(options: { on?: boolean } = {}) {
  const { result, unmount } = renderHook(
    () => {
      useRemoteBridge(options.on);
      return usePerfSampler();
    },
    { wrapper: PerfProvider },
  );
  const sampler = result.current;
  if (!sampler) {
    throw new Error('the provider supplied no sampler');
  }
  return { markPress: vi.spyOn(sampler, 'markPress'), unmount };
}

function press(init: KeyboardEventInit) {
  document.dispatchEvent(new KeyboardEvent('keydown', init));
}

describe('useRemoteBridge', () => {
  it.each(['ArrowDown', 'Enter', 'Tab'])('times a press of %s', (key) => {
    const { markPress } = bridge();

    press({ key });

    expect(markPress).toHaveBeenCalledOnce();
  });

  it('leaves a key the remote does not send untimed', () => {
    const { markPress } = bridge();

    press({ key: 'a' });

    expect(markPress).not.toHaveBeenCalled();
  });

  it('times nothing while it is off', () => {
    const { markPress } = bridge({ on: false });

    press({ key: 'ArrowDown' });

    expect(markPress).not.toHaveBeenCalled();
  });

  it('stops timing once the screen unmounts', () => {
    const { markPress, unmount } = bridge();

    unmount();
    press({ key: 'ArrowDown' });

    expect(markPress).not.toHaveBeenCalled();
  });

  it('times nothing outside a perf provider', () => {
    const spy = vi.spyOn(document, 'addEventListener');

    renderHook(() => useRemoteBridge());

    expect(spy).not.toHaveBeenCalledWith('keydown', expect.any(Function), true);
  });
});
