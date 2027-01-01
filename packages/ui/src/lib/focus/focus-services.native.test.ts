import { describe, expect, it, vi } from 'vitest';
import { createFocusServices } from './focus-services';

describe('the native remote', () => {
  it('moves the ring of its own app alone', () => {
    const first = createFocusServices(true);
    const second = createFocusServices(true);
    const a = vi.fn();
    const b = vi.fn();
    first.remote.subscribe(a);
    second.remote.subscribe(b);
    first.remote.stepRing('down');
    second.remote.stepRing('up');
    expect(a).toHaveBeenCalledExactlyOnceWith('down');
    expect(b).toHaveBeenCalledExactlyOnceWith('up');
  });
});
