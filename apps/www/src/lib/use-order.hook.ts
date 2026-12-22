import { useEffect, useState } from 'react';
import { fetchOrder, forgetOrder, type Order, takeOrder } from '#site/lib/plus-orders';

const ASK_AGAIN_MS = 4000;

/** What became of the purchase this browser made, `none` when it made none. */
export type OrderView = Order | { state: 'loading' | 'none' | 'failed' };

async function readOrder(order: string | null, signal: AbortSignal): Promise<OrderView> {
  return order ? fetchOrder(order, signal) : { state: 'none' };
}

const SETTLED = new Set<OrderView['state']>(['none', 'used', 'ended']);

function follow(order: string | null, show: (view: OrderView) => void): () => void {
  const abort = new AbortController();
  let last: OrderView = { state: 'loading' };
  const tell = (view: OrderView) => {
    last = view;
    show(view);
    if (SETTLED.has(view.state)) {
      forgetOrder();
      stop();
    }
  };
  const ask = () => {
    if (document.visibilityState === 'visible') {
      readOrder(order, abort.signal).then(tell, () => {
        if (!abort.signal.aborted && last.state === 'loading') {
          tell({ state: 'failed' });
        }
      });
    }
  };
  const timer = setInterval(() => last.state !== 'ready' && ask(), ASK_AGAIN_MS);
  const stop = () => {
    abort.abort();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', ask);
  };
  document.addEventListener('visibilitychange', ask);
  ask();
  return stop;
}

/** Reads what became of the purchase this browser made: again until its licence is ready, then
 *  each time the reader comes back to the page, until a server has it. */
export function useOrder(): OrderView {
  const [view, setView] = useState<OrderView>({ state: 'loading' });

  useEffect(() => follow(takeOrder(), setView), []);

  return view;
}
