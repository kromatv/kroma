import type { KromaClient } from '@kromatv/client';
import type { MediaCard } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';

const FRESH_MS = 10_000;

type Title = Pick<MediaCard, 'id' | 'durationMs'>;

interface Asked {
  id: string;
  staleAt: number;
  said: Promise<number | null>;
}

const askedAtPress = new WeakMap<KromaClient, Asked>();

function ask(client: KromaClient, { id, durationMs }: Title): Promise<number | null> {
  return client.playback.itemProgress(id).then(
    (progress) => resumeSeconds(progress, durationMs),
    () => null,
  );
}

function takeAsked(client: KromaClient, id: string): Promise<number | null> | null {
  const asked = askedAtPress.get(client);
  askedAtPress.delete(client);
  return asked?.id === id && Date.now() < asked.staleAt ? asked.said : null;
}

/** Asks where the viewer left a title as they press Play on it. The player that opens reads the
 * answer with {@link whereLeft}. */
export function askWhereLeft(client: KromaClient, title: Title): void {
  if (client.hasAuth) {
    const said = ask(client, title);
    askedAtPress.set(client, { id: title.id, staleAt: Date.now() + FRESH_MS, said });
  }
}

/** Where the viewer left a title, in seconds, 0 for its beginning. Null when nobody is signed in,
 * and when the server has not said within `waitsMs`. */
export async function whereLeft(
  client: KromaClient,
  title: Title,
  waitsMs: number,
): Promise<number | null> {
  if (!client.hasAuth) {
    return null;
  }
  const said = takeAsked(client, title.id) ?? ask(client, title);
  return Promise.race([said, new Promise<null>((settle) => setTimeout(settle, waitsMs, null))]);
}
