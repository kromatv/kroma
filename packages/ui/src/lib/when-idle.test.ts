import { describe, expect, it, vi } from 'vitest';
import { whenIdle } from './when-idle';

describe('whenIdle', () => {
  it('waits for the device to be idle, and no longer than it was given', () => {
    const idle = vi.fn(() => 7);
    const cancel = vi.fn();
    vi.stubGlobal('requestIdleCallback', idle);
    vi.stubGlobal('cancelIdleCallback', cancel);
    const run = vi.fn();

    whenIdle(run, 250)();

    expect(idle).toHaveBeenCalledExactlyOnceWith(run, { timeout: 250 });
    expect(cancel).toHaveBeenCalledExactlyOnceWith(7);
  });

  it('runs right after on a device that does not say when it is idle', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', undefined);
    const run = vi.fn();
    const cancelled = vi.fn();

    whenIdle(run, 250);
    whenIdle(cancelled, 250)();
    vi.advanceTimersByTime(0);

    expect(run).toHaveBeenCalledOnce();
    expect(cancelled).not.toHaveBeenCalled();
  });
});
