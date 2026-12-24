import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isBetterWay } from './round-trip';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Answers each time after the next of its delays, the last one for good. */
function answering(delays: Record<string, number[]>) {
  const asked: string[] = [];
  const ask = async (base: string) => {
    const waits = delays[base] ?? [];
    const wait = waits.length > 1 ? waits.shift() : waits[0];
    asked.push(base);
    await new Promise((arrive) => setTimeout(arrive, wait));
    return wait !== undefined;
  };
  return { ask, asked };
}

async function verdict(ask: (base: string) => Promise<boolean>) {
  const pending = isBetterWay('direct', 'usual', ask);
  await vi.runAllTimersAsync();
  return pending;
}

describe('isBetterWay', () => {
  it('does not count the time a first answer spent opening its connection', async () => {
    const { ask, asked } = answering({ direct: [400, 90], usual: [10] });

    await expect(verdict(ask)).resolves.toBe(true);
    expect(asked).toEqual(['direct', 'direct']);
  });

  it('leaves alone an address that stopped answering', async () => {
    const { ask } = answering({ usual: [500] });

    await expect(verdict(ask)).resolves.toBe(false);
  });

  it.each([
    { usual: 450, better: false },
    { usual: 451, better: true },
  ])('takes one at 300 ms: $better, against a usual one at $usual ms', async (far) => {
    const { ask } = answering({ direct: [300], usual: [far.usual] });

    await expect(verdict(ask)).resolves.toBe(far.better);
  });
});
