import type { KromaClient } from '@kromatv/client';
import type { MediaCard } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';

const FRESH_MS = 10_000;

type Title = Pick<MediaCard, 'id' | 'durationMs'>;

interface Late {
  id: string;
  staleAt: number;
  said: Promise<number | null>;
}

const lateAnswers = new WeakMap<KromaClient, Late>();

function ask(client: KromaClient, { id, durationMs }: Title): Promise<number | null> {
  return client.playback.itemProgress(id).then(
    (progress) => resumeSeconds(progress, durationMs),
    () => null,
  );
}

const within = (said: Promise<number | null>, waitsMs: number) =>
  Promise.race([said, new Promise<null>((settle) => setTimeout(settle, waitsMs, null))]);

function takeLate(client: KromaClient, id: string): Promise<number | null> | null {
  const late = lateAnswers.get(client);
  lateAnswers.delete(client);
  return late?.id === id && Date.now() < late.staleAt ? late.said : null;
}

/** Asks where the viewer left a title as they press Play on it. Null when the server has not said
 * within `waitsMs`: the player that opens then reads the same answer with {@link whereLeft}. */
export async function askWhereLeft(
  client: KromaClient,
  title: Title,
  waitsMs: number,
): Promise<number | null> {
  if (!client.hasAuth) {
    return null;
  }
  const said = ask(client, title);
  const soon = await within(said, waitsMs);
  if (soon === null) {
    lateAnswers.set(client, { id: title.id, staleAt: Date.now() + FRESH_MS, said });
  }
  return soon;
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
  return within(takeLate(client, title.id) ?? ask(client, title), waitsMs);
}
