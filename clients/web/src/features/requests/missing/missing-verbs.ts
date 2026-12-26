import type { QueryClient } from '@kromatv/client/query';
import type { CalendarEntry } from '@kromatv/client/requests';
import {
  episodeRefs,
  isFollowed,
  type MissingGroup,
} from '#web/features/requests/missing/missing-model';

/** `search` queues what the server already wants, `follow` records the want,
 * `request` asks for it. */
export type GroupAction = 'search' | 'follow' | 'request' | 'none';

export interface MissingRights {
  canMonitor: boolean;
  canManage: boolean;
}

/** What someone holding `rights` may do about `group`. */
export function actionOf(group: MissingGroup, rights: MissingRights): GroupAction {
  if (!isFollowed(group)) {
    return rights.canMonitor ? 'follow' : 'request';
  }
  const canSearch = rights.canMonitor || (rights.canManage && group.requestId !== null);
  return canSearch ? 'search' : 'none';
}

/** The one action `actions` agree on, `mixed` when they differ or there are none. */
export function sharedAction(actions: readonly GroupAction[]): GroupAction | 'mixed' {
  const [action = 'mixed', ...others] = new Set(actions);
  return others.length === 0 ? action : 'mixed';
}

interface MissingOrder {
  client: QueryClient;
  rights: MissingRights;
  group: MissingGroup;
  items: readonly CalendarEntry[];
}

async function search({ client, rights, group, items }: MissingOrder): Promise<boolean> {
  if (rights.canMonitor) {
    const answer = await client.monitoring.search(group.kind, group.tmdbId, episodeRefs(items));
    return answer.started;
  }
  const requests = [group.requestId].filter((id) => id !== null);
  await Promise.all(requests.map((id) => client.requests.autoSearch(id)));
  return true;
}

async function follow({ client, group, items }: MissingOrder): Promise<boolean> {
  await client.monitoring.monitor(group.kind, group.tmdbId, { preset: 'none' });
  const episodes = episodeRefs(items);
  if (episodes.length > 0) {
    await client.monitoring.setEpisodes(group.tmdbId, {
      episodes: episodes.map(({ season, episode }) => ({ season, episode, monitored: true })),
    });
  }
  return true;
}

async function ask({ client, group, items }: MissingOrder): Promise<boolean> {
  await client.requests.create({
    kind: group.kind,
    tmdbId: group.tmdbId,
    seasons: null,
    episodes: episodeRefs(items),
  });
  return true;
}

const VERBS: Record<GroupAction, (order: MissingOrder) => Promise<boolean>> = {
  search,
  follow,
  request: ask,
  none: () => Promise.resolve(false),
};

/** Does what the rights allow about `items` of a group, and answers whether the
 * server started anything. */
export function carryOut(order: MissingOrder): Promise<boolean> {
  return VERBS[actionOf(order.group, order.rights)](order);
}
