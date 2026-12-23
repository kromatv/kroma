import type { Io } from './io';

const WEB_DEV_URL = 'http://localhost:3000';

/** Where a module's pages open for the server on `url`: the server itself when
 *  it serves the web client, the Vite one of the checkout `repo` when it
 *  serves none, and `null` when there is neither. */
export async function webClient(
  url: string,
  repo: string | null,
  io: Pick<Io, 'fetch'>,
): Promise<string | null> {
  const served = await io.fetch(`${url}/`, { headers: { accept: 'text/html' } }).then(
    (res) => res.ok,
    () => false,
  );
  if (served) {
    return url;
  }
  return repo ? WEB_DEV_URL : null;
}
