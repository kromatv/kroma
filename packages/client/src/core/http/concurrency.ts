export type Concurrency = 'share' | 'latest';

// Two signals, one abort: the policy's and the caller's. Built by hand rather
// than with `AbortSignal.any`, which the legacy webOS tier has not got.
function linked(policy: AbortSignal, caller?: AbortSignal): AbortSignal {
  if (!caller) {
    return policy;
  }
  const controller = new AbortController();
  for (const signal of [policy, caller]) {
    if (signal.aborted) {
      return signal;
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

type Task<T> = (signal?: AbortSignal) => Promise<T>;

function sharedCalls() {
  const running = new Map<string, Promise<unknown>>();
  return <T>(key: string, task: Task<T>): Promise<T> => {
    const held = running.get(key);
    if (held) {
      return held as Promise<T>;
    }
    const fresh = task().finally(() => running.delete(key));
    running.set(key, fresh);
    return fresh;
  };
}

function latestCalls() {
  const newest = new Map<string, AbortController>();
  return <T>(key: string, task: Task<T>, caller?: AbortSignal): Promise<T> => {
    newest.get(key)?.abort();
    const controller = new AbortController();
    newest.set(key, controller);
    return task(linked(controller.signal, caller)).finally(() => {
      if (newest.get(key) === controller) {
        newest.delete(key);
      }
    });
  };
}

/** The policy each request runs under. `share` hands an in-flight promise to an
 * identical call; `latest` aborts the previous call under the same key. Both are
 * keyed per context, so two clients never share a request. */
export function concurrencyGate() {
  const share = sharedCalls();
  const latest = latestCalls();

  return function underPolicy<T>(
    key: string,
    options: { concurrency?: Concurrency; signal?: AbortSignal } | undefined,
    task: Task<T>,
  ): Promise<T> {
    switch (options?.concurrency) {
      case 'share':
        return share(key, task);
      case 'latest':
        return latest(key, task, options.signal);
      default:
        return task(options?.signal);
    }
  };
}
