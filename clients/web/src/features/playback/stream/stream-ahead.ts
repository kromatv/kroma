import { type FilmBeginning, readBeginning } from '@kromatv/core';
import type { StreamUrls } from '#web/features/playback/stream/stream-urls';
import { fetchApart } from '#web/shared/lib/connection/apart';

interface Ahead {
  response: Response;
  film: FilmBeginning;
}

interface Held {
  url: string;
  asking: AbortController;
  answer: Promise<Ahead | null>;
  isIn: boolean;
  askers: Set<symbol>;
  leaving?: ReturnType<typeof setTimeout>;
}

const KEPT_MS = 5 * 60_000;
const HANDOVER_MS = 3000;
const MOST_HELD = 3;

const nothing = () => undefined;

const held = new Map<string, Held>();

/** Asks for the beginning of a film nobody has pressed Play on yet, for
 * `askStream` to pick up. One travels at a time: a film nobody asks for any more
 * makes way, and one that is still asked for goes first. The answer is for when
 * whoever asked leaves. What was read by then is kept for a while, and the rest
 * given up after the time a player takes to replace the page that asked. */
export function askAhead({ beginning, ahead }: StreamUrls): () => void {
  if (!beginning || !ahead) {
    return nothing;
  }
  const asker = Symbol(beginning);
  const film = held.get(beginning) ?? hold(beginning, ahead);
  film.askers.add(asker);
  makeRoom();
  return () => leave(film, asker);
}

function leave(film: Held, asker: symbol): void {
  film.askers.delete(asker);
  clearTimeout(film.leaving);
  film.leaving = setTimeout(() => {
    if (film.askers.size === 0 && !film.isIn) {
      letGo(film);
    }
  }, HANDOVER_MS);
}

function hold(url: string, ahead: string): Held {
  const asking = new AbortController();
  const before = onTheirWay().map(({ answer }) => answer);
  const answer = Promise.all(before)
    .then(() => ask(ahead, asking.signal))
    .catch(() => null);
  const film: Held = { url, asking, answer, isIn: false, askers: new Set() };
  held.set(url, film);
  void answer.then((read) => {
    film.isIn = true;
    if (!read) {
      letGo(film);
    }
  });
  setTimeout(() => letGo(film), KEPT_MS);
  return film;
}

const onTheirWay = () => [...held.values()].filter(({ isIn }) => !isIn);

function makeRoom(): void {
  const tooMany = held.size - MOST_HELD;
  const left = [...held.values()].filter(({ askers }) => askers.size === 0);
  left.filter(({ isIn }, oldest) => !isIn || oldest < tooMany).forEach(letGo);
}

function letGo(film: Held): void {
  if (held.get(film.url) === film) {
    held.delete(film.url);
    film.asking.abort();
  }
}

/** The beginning asked for ahead at `url`, once. */
export async function takeAhead(url: string, signal: AbortSignal): Promise<Ahead | null> {
  const taken = held.get(url);
  if (!taken) {
    return null;
  }
  held.delete(url);
  onTheirWay().forEach(letGo);
  signal.addEventListener('abort', () => taken.asking.abort());
  const ahead = await taken.answer;
  return ahead && { ...ahead, film: openedAgain(ahead.film, signal) };
}

async function ask(url: string, signal: AbortSignal): Promise<Ahead | null> {
  const response = await fetchApart(url, { signal });
  return response.ok ? { response, film: await readBeginning(response) } : null;
}

/** The server gives up a film nobody plays in less than a minute, so whatever
 * comes after the beginning waits until it was told that this one is played. It
 * answers with the list of what it has of the film by now, which is the next thing
 * the player asks for. */
function openedAgain(film: FilmBeginning, signal: AbortSignal): FilmBeginning {
  const opened = fetch(film.from, { signal })
    .then((answer) => (answer.ok ? answer.blob() : null))
    .catch(() => null);
  const lists = new Map([[film.from, opened]]);
  const nearlyIn = Promise.all([film.last.nearlyIn, opened]).then(nothing);
  nearlyIn.catch(nothing);
  return {
    ...film,
    last: { ...film.last, nearlyIn },
    take: async (uri) => {
      const file = await film.take(uri);
      if (file) {
        return file;
      }
      const list = lists.get(uri);
      lists.delete(uri);
      await opened;
      return list ?? null;
    },
  };
}
