import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { ItemId, ProgressEntry } from '@kromatv/client/media';

interface Viewing {
  itemId: ItemId;
  viewer: UserId;
}

interface Asked extends Viewing {
  at: number;
  answer: Promise<ProgressEntry | null>;
}

const FRESH_MS = 60_000;

const asked = new WeakMap<KromaClient, Asked>();

function freshly(client: KromaClient, { itemId, viewer }: Viewing): Asked | null {
  const early = asked.get(client);
  const fits = early?.itemId === itemId && early.viewer === viewer;
  return fits && Date.now() - early.at < FRESH_MS ? early : null;
}

function drop(client: KromaClient, early: Asked): void {
  if (asked.get(client) === early) {
    asked.delete(client);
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
  const entry = { ...viewing, at: Date.now(), answer };
  answer.catch(() => drop(client, entry));
  asked.set(client, entry);
  return answer;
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
  return early.answer.finally(() => drop(client, early));
}
