/** How long the server keeps a film that it got ready and nobody plays, less a margin. */
const KEPT_MS = 120_000;

const answeredAt = new Map<string, number>();

// A ticket is renewed and a subtitle chosen without the film being another one.
const filmOf = (url: string) => url.replace(/[?&](?:t|subtitle)=[^&]*/g, '');

/** Has the server write the beginning of the film that a player would open at `url`. */
export async function getReady(url: string): Promise<void> {
  const answer = await fetch(url, { method: 'POST' }).catch(() => null);
  if (answer?.ok) {
    answeredAt.set(filmOf(url), Date.now());
  }
}

/** Whether the server got the film at `url` ready of late. True once for each time it did. */
export function takeReady(url: string): boolean {
  const film = filmOf(url);
  const at = answeredAt.get(film);
  answeredAt.delete(film);
  return at !== undefined && Date.now() - at < KEPT_MS;
}
