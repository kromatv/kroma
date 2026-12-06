import { describe, expect, it } from 'vitest';
import { budgetKey, networkOf, takeDaily } from './limits';
import { memoryCounters } from './test-support';

const DAY = 24 * 60 * 60;

describe('daily budgets', () => {
  it('admit `limit` takes, then refuse until the day turns', async () => {
    const kv = memoryCounters();
    const now = 100 * DAY + 5;

    expect(await takeDaily(kv, 'k', 2, now)).toBe(true);
    expect(await takeDaily(kv, 'k', 2, now)).toBe(true);
    expect(await takeDaily(kv, 'k', 2, now)).toBe(false);
    expect(await takeDaily(kv, 'k', 2, now + DAY)).toBe(true);
  });

  it('keep one key’s budget apart from another’s', async () => {
    const kv = memoryCounters();

    expect(await takeDaily(kv, 'a', 1, 0)).toBe(true);
    expect(await takeDaily(kv, 'b', 1, 0)).toBe(true);
    expect(await takeDaily(kv, 'a', 1, 0)).toBe(false);
  });
});

describe('the address key', () => {
  it('is stable, case-blind and reveals nothing', async () => {
    const a = await budgetKey('s', 'Reader@Example.test');

    expect(await budgetKey('s', 'reader@example.test ')).toBe(a);
    expect(await budgetKey('s', 'other@example.test')).not.toBe(a);
    expect(await budgetKey('another', 'reader@example.test')).not.toBe(a);
    expect(a).not.toMatch(/reader|example/i);
  });
});

describe('the caller network', () => {
  it('is an IPv4 address itself', () => {
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
  });

  it('is the /64 of an IPv6 address, however it is written', () => {
    const network = networkOf('2001:db8:1:2:aaaa:bbbb:cccc:dddd');

    expect(networkOf('2001:0DB8:0001:0002::1')).toBe(network);
    expect(networkOf('2001:db8:1:2::')).toBe(network);
    expect(networkOf('2001:db8:1:3::1')).not.toBe(network);
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::/64');
  });
});
