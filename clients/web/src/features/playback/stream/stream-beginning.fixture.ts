/** The body of a film's beginning, of the files called by the keys of `texts`. */
export function beginningOf(texts: Record<string, string>): Blob {
  const bytes = new TextEncoder();
  const files = Object.entries(texts).map(([name, text]) => ({ name, body: bytes.encode(text) }));
  const listed = files.map(({ name, body }) => ({ name, seconds: 0, size: body.length }));
  const contents = bytes.encode(JSON.stringify({ files: listed }));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, contents.length);
  return new Blob([length, contents, ...files.map(({ body }) => body)]);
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
    return Promise.resolve().then(() => {
      signal?.throwIfAborted();
      return answer(url);
    });
  };
  return { asked, fetch };
}
