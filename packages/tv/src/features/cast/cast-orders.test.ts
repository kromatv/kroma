import { describe, expect, it, vi } from 'vitest';
import { createCastOrders } from '#tv/features/cast/cast-orders';

const order = (seq: number) => ({ seq, command: { type: 'pause' } as const });

function television() {
  const carryOut = vi.fn(async () => undefined);
  return { orders: createCastOrders(), carryOut };
}

describe('the orders of one television', () => {
  it('carries out an order and remembers its number', async () => {
    const { orders, carryOut } = television();

    const taken = await orders.take(order(1), carryOut);

    expect(taken).toBe(true);
    expect(carryOut).toHaveBeenCalledExactlyOnceWith({ type: 'pause' });
    expect(orders.last()).toBe(1);
  });

  it.each([1, 2])('skips order %i once order 2 is carried out', async (seq) => {
    const { orders, carryOut } = television();
    await orders.take(order(2), carryOut);

    const taken = await orders.take(order(seq), carryOut);

    expect(taken).toBe(false);
    expect(carryOut).toHaveBeenCalledOnce();
    expect(orders.last()).toBe(2);
  });

  it('counts an order as taken while it is still being carried out', async () => {
    const { orders } = television();

    void orders.take(order(1), () => new Promise(() => undefined));

    expect(orders.last()).toBe(1);
  });

  it('takes order 1 again once it starts over', async () => {
    const { orders, carryOut } = television();
    await orders.take(order(1), carryOut);

    orders.startOver();

    expect(await orders.take(order(1), carryOut)).toBe(true);
  });
});
