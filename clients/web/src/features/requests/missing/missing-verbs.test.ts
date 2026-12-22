import { RequestId } from '@kromatv/client/requests';
import { describe, expect, it, vi } from 'vitest';
import { createWebTestClient } from '#web/shared/lib/providers/web-runtime.fixture';
import { missingEntry, missingFilm } from '../requests.fixture';
import { groupByTitle, type MissingGroup } from './missing-model';
import { actionOf, carryOut, type MissingRights, sharedAction } from './missing-verbs';

const MEMBER: MissingRights = { canMonitor: false, canManage: false };
const REQUEST_MANAGER: MissingRights = { canMonitor: false, canManage: true };
const LIBRARY_MANAGER: MissingRights = { canMonitor: true, canManage: false };

function only(entry = missingEntry()): MissingGroup {
  const [group] = groupByTitle([entry]);
  if (!group) {
    throw new Error('one entry makes one group');
  }
  return group;
}

const GAP = only();
const MONITORED = only(missingEntry({ status: 'wanted' }));
const REQUESTED = only(missingEntry({ requestId: RequestId.parse('r1') }));
const FILM = only(missingFilm());

function server() {
  const calls = {
    monitoring: {
      search: vi.fn(async () => ({ started: false })),
      monitor: vi.fn(async () => ({})),
      setEpisodes: vi.fn(async () => ({})),
    },
    requests: { autoSearch: vi.fn(async () => ({})), create: vi.fn(async () => ({})) },
  };
  const client = createWebTestClient(calls);
  const run = (group: MissingGroup, rights: MissingRights) =>
    carryOut({ client, rights, group, items: group.items });
  return { ...calls, run };
}

describe('what someone may do about a missing title', () => {
  it.each([
    { who: 'a member', about: 'a gap', rights: MEMBER, group: GAP, action: 'request' },
    {
      who: 'a request manager',
      about: 'a gap',
      rights: REQUEST_MANAGER,
      group: GAP,
      action: 'request',
    },
    {
      who: 'a library manager',
      about: 'a gap',
      rights: LIBRARY_MANAGER,
      group: GAP,
      action: 'follow',
    },
    { who: 'a member', about: 'a request', rights: MEMBER, group: REQUESTED, action: 'none' },
    {
      who: 'a request manager',
      about: 'a request',
      rights: REQUEST_MANAGER,
      group: REQUESTED,
      action: 'search',
    },
    {
      who: 'a request manager',
      about: 'a followed title',
      rights: REQUEST_MANAGER,
      group: MONITORED,
      action: 'none',
    },
    {
      who: 'a library manager',
      about: 'a followed title',
      rights: LIBRARY_MANAGER,
      group: MONITORED,
      action: 'search',
    },
  ])('is to $action $about, for $who', ({ rights, group, action }) => {
    expect(actionOf(group, rights)).toBe(action);
  });
});

describe('the action several titles share', () => {
  it('is the one they agree on', () => {
    expect(sharedAction(['search', 'search'])).toBe('search');
  });

  it('is mixed when they differ, and when there is none', () => {
    expect(sharedAction(['search', 'follow'])).toBe('mixed');
    expect(sharedAction([])).toBe('mixed');
  });
});

describe('carrying out an action', () => {
  it('says whether a library manager’s search started', async () => {
    const { monitoring, run } = server();

    expect(await run(MONITORED, LIBRARY_MANAGER)).toBe(false);

    monitoring.search.mockResolvedValue({ started: true });

    expect(await run(MONITORED, LIBRARY_MANAGER)).toBe(true);
    expect(monitoring.search).toHaveBeenCalledWith('show', 1399, [{ season: 1, episode: 2 }]);
  });

  it('searches the request itself for a request manager', async () => {
    const { requests, monitoring, run } = server();

    expect(await run(REQUESTED, REQUEST_MANAGER)).toBe(true);

    expect(requests.autoSearch).toHaveBeenCalledWith('r1');
    expect(monitoring.search).not.toHaveBeenCalled();
  });

  it('follows a show for the episodes it lacks, and none of the others', async () => {
    const { monitoring, run } = server();

    expect(await run(GAP, LIBRARY_MANAGER)).toBe(true);

    expect(monitoring.monitor).toHaveBeenCalledWith('show', 1399, { preset: 'none' });
    expect(monitoring.setEpisodes).toHaveBeenCalledWith(1399, {
      episodes: [{ season: 1, episode: 2, monitored: true }],
    });
  });

  it('follows a film with no episode to name', async () => {
    const { monitoring, run } = server();

    expect(await run(FILM, LIBRARY_MANAGER)).toBe(true);

    expect(monitoring.monitor).toHaveBeenCalledWith('movie', 693134, { preset: 'none' });
    expect(monitoring.setEpisodes).not.toHaveBeenCalled();
  });

  it('asks for the episodes a member may not follow', async () => {
    const { requests, run } = server();

    expect(await run(GAP, MEMBER)).toBe(true);

    expect(requests.create).toHaveBeenCalledWith({
      kind: 'show',
      tmdbId: 1399,
      seasons: null,
      episodes: [{ season: 1, episode: 2 }],
    });
  });

  it('starts nothing when nothing may be done', async () => {
    const { requests, monitoring, run } = server();

    expect(await run(REQUESTED, MEMBER)).toBe(false);

    expect(requests.autoSearch).not.toHaveBeenCalled();
    expect(monitoring.search).not.toHaveBeenCalled();
  });
});
