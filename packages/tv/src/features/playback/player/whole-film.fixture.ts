/** A `fetch` answered by a server that has the whole film, from `startSec` on. */
export function wholeFilmFrom(startSec: string): () => Promise<Response> {
  const headers = { 'X-Hls-Start': startSec, 'X-Hls-Whole': '1' };
  return () => Promise.resolve(new Response('', { headers }));
}
