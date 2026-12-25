import { type FilmBeginning, readBeginning } from '@kromatv/core';
import type { StreamUrls } from '#web/features/playback/stream/stream-urls';
import { fetchApart } from '#web/shared/lib/connection/apart';

interface Ahead {
  response: Response;
  film: FilmBeginning;
}

interface Held {
  at: number;
  asking: AbortController;
  answer: Promise<Ahead | null>;
  leaving?: ReturnType<typeof setTimeout>;
}

const KEPT_MS = 5 * 60_000;
const HANDOVER_MS = 3000;

const nothing = () => undefined;

const held = new Map<string, Held>();

/** Asks for the beginning of a film nobody has pressed Play on yet, for
 * `askStream` to pick up. The answer lets go of it, after the time a player
 * takes to replace the page that asked. */
export function askAhead({ beginning, ahead }: StreamUrls): () => void {
  if (!beginning || !ahead) {
    return nothing;
  }
  const mine = fresh(beginning) ?? hold(beginning, ahead);
  clearTimeout(mine.leaving);
  return () => {
    clearTimeout(mine.leaving);
    mine.leaving = setTimeout(() => held.get(beginning) === mine && letGo(), HANDOVER_MS);
  };
}

function fresh(url: string): Held | null {
  const kept = held.get(url);
  return kept && Date.now() - kept.at < KEPT_MS ? kept : null;
}

function hold(url: string, ahead: string): Held {
  letGo();
  const asking = new AbortController();
  const answer = ask(ahead, asking.signal).catch(() => null);
  const mine = { at: Date.now(), asking, answer };
  held.set(url, mine);
  return mine;
}

function letGo(): void {
  held.forEach(({ asking }) => asking.abort());
  held.clear();
}

/** The beginning asked for ahead at `url`, once. */
export async function takeAhead(url: string, signal: AbortSignal): Promise<Ahead | null> {
  const taken = fresh(url);
  if (!taken) {
    return null;
  }
  held.delete(url);
  signal.addEventListener('abort', () => taken.asking.abort());
  const ahead = await taken.answer;
  return ahead && { ...ahead, film: openedAgain(ahead.film, signal) };
}

async function ask(url: string, signal: AbortSignal): Promise<Ahead | null> {
  const response = await fetchApart(url, { signal });
  return response.ok ? { response, film: await readBeginning(response) } : null;
}

/** The server gives up a film nobody plays in less than a minute, so whatever
 * comes after the beginning waits until it was told that this one is played. */
function openedAgain(film: FilmBeginning, signal: AbortSignal): FilmBeginning {
  const opened = fetchApart(film.from, { signal }).catch(nothing);
  return {
    ...film,
    take: async (uri) => {
      const file = await film.take(uri);
      if (!file) {
        await opened;
      }
      return file;
    },
  };
}
