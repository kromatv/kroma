import { describe, expect, it, vi } from 'vitest';
import { notifyAll, subscribe } from './listeners';

describe('subscribe', () => {
  it('lets a listener hear every notice until it unsubscribes', () => {
    const listeners = new Set<() => void>();
    const heard = vi.fn();
    const unsubscribe = subscribe(listeners, heard);

    notifyAll(listeners);
    unsubscribe();
    notifyAll(listeners);

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('leaves the other listeners subscribed when one leaves', () => {
    const listeners = new Set<() => void>();
    const staying = vi.fn();
    subscribe(listeners, staying);
    const unsubscribe = subscribe(listeners, vi.fn());

    unsubscribe();
    notifyAll(listeners);

    expect(staying).toHaveBeenCalledTimes(1);
  });
});
