import { KromaApiError, type KromaClient } from '@kromatv/client';
import { ItemId, type MediaItem, ShowId, type SubjectId } from '@kromatv/client/media';

const TITLES_IN_PROGRESS = 6;
const LISTED_TITLES = 6;
const NEAR = 3;
const FAR = 10;

type Run = MediaItem[];

async function runFrom(client: KromaClient, item: MediaItem): Promise<Run> {
  return item.showId ? [item, ...(await client.playback.following(item.id))] : [item];
}

function goneIsNull(error: unknown): null {
  if (error instanceof KromaApiError && error.status === 404) {
    return null;
  }
  throw error;
}

async function listedRun(client: KromaClient, id: SubjectId): Promise<Run> {
  const film = await client.media.item(ItemId.parse(id)).catch(goneIsNull);
  if (film) {
    return [film];
  }
  const next = await client.playback.upNext(ShowId.parse(id)).catch(goneIsNull);
  return next ? runFrom(client, next.item) : [];
}

function across(runs: readonly Run[], from: number, to: number): MediaItem[] {
  const depths = Array.from({ length: to - from }, (_, at) => from + at);
  return depths.flatMap((depth) => runs.flatMap((run) => run[depth] ?? []));
}

/** What the viewer is likely to watch next, the likeliest first: the next few
 * episodes of what they are in the middle of, their list, then the episodes
 * further on. Rejects when the server leaves any of it unanswered. */
export async function titlesAhead(client: KromaClient): Promise<MediaItem[]> {
  const [inProgress, listed, watched] = await Promise.all([
    client.playback.continueWatching(),
    client.playback.myList(),
    client.playback.watched(),
  ]);
  const [runs, saved] = await Promise.all([
    Promise.all(inProgress.slice(0, TITLES_IN_PROGRESS).map(({ item }) => runFrom(client, item))),
    Promise.all(listed.slice(0, LISTED_TITLES).map((id) => listedRun(client, id))),
  ]);
  const seen = new Set<string>(watched);
  inProgress.forEach(({ item }) => seen.delete(item.id));
  const inOrder = [
    ...across(runs, 0, NEAR),
    ...across(saved, 0, NEAR),
    ...across(runs, NEAR, FAR),
  ].filter(({ id }) => !seen.has(id));
  return [...new Map(inOrder.map((item) => [item.id, item])).values()];
}
