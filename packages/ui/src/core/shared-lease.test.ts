import { describe, expect, it, vi } from 'vitest';
import { sharedLease } from './shared-lease';

function resource() {
  const close = vi.fn();
  const open = vi.fn(() => close);
  return { open, close, hold: sharedLease(open) };
}

describe('sharedLease', () => {
  it('opens for the first holder and closes for the last', () => {
    const { open, close, hold } = resource();
    const first = hold();
    const second = hold();

    first();
    expect(close).not.toHaveBeenCalled();
    second();

    expect(open).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  });

  it('counts a holder that lets go twice once', () => {
    const { close, hold } = resource();
    const first = hold();
    hold();

    first();
    first();

    expect(close).not.toHaveBeenCalled();
  });

  it('opens again after everyone let go', () => {
    const { open, close, hold } = resource();
    hold()();

    hold()();

    expect(open).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('opens again for the next holder when opening failed', () => {
    const { open, close, hold } = resource();
    open.mockImplementationOnce(() => {
      throw new Error('no page yet');
    });

    expect(hold).toThrow('no page yet');
    hold()();

    expect(open).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledOnce();
  });
});
