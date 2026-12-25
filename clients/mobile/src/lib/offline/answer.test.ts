import { describe, expect, it, vi } from 'vitest';
import { type Lookup, noAnswerOf } from './answer';

const ONLINE = { reachable: true };
const OFFLINE = { reachable: false };

function lookup(over: Partial<Lookup> = {}): Lookup {
  return {
    data: undefined,
    isError: false,
    error: null,
    fetchStatus: 'fetching',
    refetch: vi.fn(),
    ...over,
  };
}

describe('what a screen missing an answer shows', () => {
  it('waits while the read is on its way', () => {
    expect(noAnswerOf([lookup()], ONLINE)).toBe('waiting');
  });

  it('says the server failed when a missing read failed', () => {
    const failed = lookup({ isError: true, fetchStatus: 'idle' });

    expect(noAnswerOf([lookup({ data: [] }), failed], ONLINE)).toBe('failed');
  });

  it('says nothing was kept when a missing read waits for the server', () => {
    expect(noAnswerOf([lookup({ fetchStatus: 'paused' })], ONLINE)).toBe('unkept');
  });

  it('says nothing was kept, not that the server failed, once the server is out of reach', () => {
    expect(noAnswerOf([lookup({ isError: true, fetchStatus: 'idle' })], OFFLINE)).toBe('unkept');
  });

  it('says nothing was kept at once when a missing read got no answer at all', () => {
    const error = new TypeError('Network request failed');

    expect(noAnswerOf([lookup({ isError: true, error, fetchStatus: 'idle' })], ONLINE)).toBe(
      'unkept',
    );
  });

  it('pays no attention to a read that has its answer', () => {
    const answered = lookup({ data: [], isError: true, fetchStatus: 'paused' });

    expect(noAnswerOf([answered, lookup()], ONLINE)).toBe('waiting');
  });
});
