/** The body of a film's beginning, of one file called `name` that holds `text`. */
export function beginningOf(name: string, text: string): Blob {
  const bytes = new TextEncoder();
  const file = bytes.encode(text);
  const contents = bytes.encode(
    JSON.stringify({ files: [{ name, seconds: 0, size: file.length }] }),
  );
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, contents.length);
  return new Blob([length, contents, file]);
}

/** Stands in for the server: `answers` by whole address, and a 404 for any other.
 * Hands back every address asked for, in order. */
export function streamServer(answers: Record<string, () => Response>) {
  const asked: string[] = [];
  const answer = (url: string) => {
    const response = answers[url]?.() ?? new Response(null, { status: 404 });
    return Object.defineProperty(response, 'url', { value: url });
  };
  const fetch = (url: string, { signal }: RequestInit = {}): Promise<Response> => {
    asked.push(url);
    return signal?.aborted ? Promise.reject(signal.reason) : Promise.resolve(answer(url));
  };
  return { asked, fetch };
}
