import { describe, expect, it } from 'vitest';
import { costOf, readCounters } from './spending';

const FILES = `cpu  1000 0 500 90000 20 0 10 0 0 0
cpu0 1000 0 500 90000 20 0 10 0 0 0
ctxt 123
Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs
    lo:  999999     10    0    0    0     0          0         0   999999      10    0
  eth0:    5000     12    0    0    0     0          0         0   700000      30    0
  eth1:     100      1    0    0    0     0          0         0   300000       2    0
`;

describe('readCounters', () => {
  it('counts the time the processor worked and the bytes that left the machine', () => {
    expect(readCounters(FILES)).toEqual({ cpuSeconds: 15.1, sentBytes: 1_000_000 });
  });

  it.each(['', 'eth0: 5000 12'])('counts nothing in %j, which it cannot read', (text) => {
    expect(readCounters(text)).toEqual({ cpuSeconds: 0, sentBytes: 0 });
  });
});

describe('costOf', () => {
  it('prices a visit of a quarter of an hour at about a fifth of a cent', () => {
    const cost = costOf({ seconds: 900, cpuSeconds: 20, sentBytes: 0 });

    expect(cost).toBe(1777);
  });

  it('prices what is sent', () => {
    expect(costOf({ seconds: 0, cpuSeconds: 0, sentBytes: 2e9 })).toBe(100_000);
  });
});
