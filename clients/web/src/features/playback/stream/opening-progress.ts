import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { ItemId, ProgressEntry } from '@kromatv/client/media';

/** A title, and whose place in it is asked for. */
export interface Viewing {
  itemId: ItemId;
  viewer: UserId;
}

interface Asked {
  at: number;
  answer: Promise<ProgressEntry | null>;
}

const FRESH_MS = 60_000;

const asked = new WeakMap<KromaClient, Map<string, Asked>>();

const keyOf = ({ itemId, viewer }: Viewing) => `${viewer}/${itemId}`;

const isFresh = ({ at }: Asked) => Date.now() - at < FRESH_MS;

function freshly(client: KromaClient, viewing: Viewing): Asked | null {
  const early = asked.get(client)?.get(keyOf(viewing));
  return early && isFresh(early) ? early : null;
}

function hold(client: KromaClient, viewing: Viewing, entry: Asked): void {
  const others = [...(asked.get(client) ?? [])].filter(([, other]) => isFresh(other));
  asked.set(client, new Map([...others, [keyOf(viewing), entry]]));
}

function drop(client: KromaClient, viewing: Viewing, early: Asked): void {
  if (asked.get(client)?.get(keyOf(viewing)) === early) {
    asked.get(client)?.delete(keyOf(viewing));
  }
}

/** Asks where `viewer` left a title before the page that plays it is there, for
 * `openingProgress` to pick up. Asked again within a minute, it is the same
 * answer. */
export function askOpeningProgress(
  client: KromaClient,
  viewing: Viewing,
): Promise<ProgressEntry | null> {
  const early = freshly(client, viewing);
  if (early) {
    return early.answer;
  }
  const answer = client.playback.itemProgress(viewing.itemId);
  const entry = { at: Date.now(), answer };
  answer.catch(() => drop(client, viewing, entry));
  hold(client, viewing, entry);
  return answer;
}

/** Asks once more while the page that offers a title is read. The answer in hand
 * stays there until the new one is in, for a Play pressed meanwhile. */
export async function renewOpeningProgress(
  client: KromaClient,
  viewing: Viewing,
): Promise<ProgressEntry | null> {
  const inHand = () => asked.get(client)?.get(keyOf(viewing));
  const [early, at] = [inHand(), Date.now()];
  const progress = await client.playback.itemProgress(viewing.itemId);
  if (inHand() === early) {
    hold(client, viewing, { at, answer: Promise.resolve(progress) });
  }
  return progress;
}

/** Where the viewer left a title: the answer already asked for, which serves one
 * opening, or else a new one. */
export function openingProgress(
  client: KromaClient,
  viewing: Viewing,
): Promise<ProgressEntry | null> {
  const early = freshly(client, viewing);
  if (!early) {
    return client.playback.itemProgress(viewing.itemId);
  }
  return early.answer.finally(() => drop(client, viewing, early));
}
