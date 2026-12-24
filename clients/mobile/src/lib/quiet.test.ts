import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { onceQuiet } from './quiet';

function waitingApp() {
  const queries = new QueryClient();
  const over = vi.fn();
  void onceQuiet(queries).then(over);
  return { queries, over };
}

const ask = (queries: QueryClient, key: string, answer: Promise<string>) =>
  void queries.query({ queryKey: [key], queryFn: () => answer });

const aWhile = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('waiting for the page being opened', () => {
  it('is over at once when the page asks for nothing', async () => {
    const { over } = waitingApp();

    await vi.waitFor(() => expect(over).toHaveBeenCalledOnce());
  });

  it('lasts until every read of the page has its answer', async () => {
    const home = deferred<string>();
    const list = deferred<string>();
    const { queries, over } = waitingApp();
    ask(queries, 'home', home.promise);
    ask(queries, 'list', list.promise);
    home.resolve('home');
    await aWhile();
    const early = over.mock.calls.length;

    list.resolve('list');

    await vi.waitFor(() => expect(over).toHaveBeenCalledOnce());
    expect(early).toBe(0);
  });

  it('is over for good: a read made afterwards changes nothing', async () => {
    const { queries, over } = waitingApp();
    await vi.waitFor(() => expect(over).toHaveBeenCalledOnce());

    ask(queries, 'home', Promise.resolve('home'));
    await aWhile();

    expect(queries.getQueryCache().hasListeners()).toBe(false);
  });

  it('waits for an idle moment before the answers and after them', async () => {
    const idle = vi.fn((run: () => void, _options?: { timeout: number }) => {
      queueMicrotask(run);
      return 1;
    });
    vi.stubGlobal('requestIdleCallback', idle);

    await onceQuiet(new QueryClient());

    expect(idle.mock.calls.map(([, options]) => options)).toEqual([
      { timeout: 2000 },
      { timeout: 2000 },
    ]);
  });
});
