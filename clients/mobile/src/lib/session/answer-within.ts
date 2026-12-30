/** What `ask` gets from a server, given `ms` to answer. The request is dropped
 *  then, and rejects as any other that failed. */
export async function answerWithin<T>(
  ms: number,
  ask: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    return await ask(abort.signal);
  } finally {
    clearTimeout(timer);
  }
}
