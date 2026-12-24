import { expect, it, vi } from 'vitest';
import { listen } from './listen';

it('hears an event until it is told to stop', () => {
  const target = new EventTarget();
  const heard = vi.fn();

  const stop = listen(target, 'pagehide', heard);
  target.dispatchEvent(new Event('pagehide'));
  target.dispatchEvent(new Event('pageshow'));
  stop();
  target.dispatchEvent(new Event('pagehide'));

  expect(heard).toHaveBeenCalledTimes(1);
});
