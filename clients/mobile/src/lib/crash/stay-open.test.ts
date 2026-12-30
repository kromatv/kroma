import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stayOpen } from './stay-open';

const close = vi.fn();
let handler: (error: unknown, isFatal?: boolean) => void;

beforeEach(() => {
  handler = close;
  vi.stubGlobal('ErrorUtils', {
    getGlobalHandler: () => handler,
    setGlobalHandler: (next: typeof handler) => {
      handler = next;
    },
  });
});

describe('stayOpen', () => {
  it('lets an error that nobody caught be written down, and no longer close the app', () => {
    const error = new Error('x is undefined');
    stayOpen();

    handler(error, true);

    expect(close.mock.calls).toEqual([[error, false]]);
  });

  it('leaves the app as it was until it is asked to', () => {
    const error = new Error('x is undefined');

    handler(error, true);

    expect(close.mock.calls).toEqual([[error, true]]);
  });
});
