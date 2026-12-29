import { createQueryClient } from '@kromatv/client/query';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, vi } from 'vitest';

const endpoint = () => vi.fn();

const BASE_URL = 'http://kroma.test';

const domains = {
  media: {
    movieCards: endpoint(),
    shows: endpoint(),
    showCards: endpoint(),
    show: endpoint(),
    item: endpoint(),
    featured: endpoint(),
    similarCards: endpoint(),
    people: endpoint(),
    person: endpoint(),
    homeCards: endpoint(),
    bandCards: endpoint(),
    health: endpoint(),
    splash: endpoint(),
  },
  playback: {
    progress: endpoint(),
    continueWatching: endpoint(),
    upNext: endpoint(),
    following: endpoint(),
  },
  discovery: { detail: endpoint(), trending: endpoint() },
  requests: { list: endpoint(), calendar: endpoint(), missing: endpoint() },
  accounts: { config: endpoint(), sessions: endpoint(), passkeys: { list: endpoint() } },
  notifications: { list: endpoint(), prefs: endpoint(), push: { key: endpoint() } },
  releases: { list: endpoint() },
  sso: { identities: endpoint() },
};

type Endpoint = (...args: unknown[]) => unknown;
type Namespace = { [name: string]: Endpoint | Namespace };
interface Options {
  queryKey: unknown[];
  queryFn: () => unknown;
}
type QueryNamespace = { [name: string]: ((...args: unknown[]) => Options) | QueryNamespace };

function queriesOf(node: Namespace, path: readonly string[]): QueryNamespace {
  const tree: QueryNamespace = {};
  for (const [name, member] of Object.entries(node)) {
    const here = [...path, name];
    tree[name] =
      typeof member === 'function'
        ? (...args: unknown[]) => ({
            queryKey: ['kroma', BASE_URL, ...here, ...args],
            queryFn: () => member(...args),
          })
        : queriesOf(member, here);
  }
  return tree;
}

const actualClient = createQueryClient({ baseUrl: BASE_URL });
const stubs = { ...domains, query: queriesOf(domains, []) };
export const c = Object.defineProperties({} as typeof actualClient & typeof stubs, {
  ...Object.getOwnPropertyDescriptors(actualClient),
  ...Object.getOwnPropertyDescriptors(stubs),
});

// oxlint-disable-next-line typescript/no-explicit-any -- the options are heterogeneous by design
export async function run(opts: any, cache = new QueryClient()) {
  return await opts.queryFn({ client: cache });
}

export function show(id: string, genres: string[] = [], tmdbId: number | null = null) {
  return { id, metadata: { genres, tmdbId } };
}

/** Registers the per-test reset every `queries` suite shares. */
export function installHarness(): void {
  beforeEach(() => {
    vi.resetAllMocks();
    c.media.shows.mockResolvedValue([]);
    c.media.showCards.mockResolvedValue([]);
    c.playback.upNext.mockResolvedValue(null);
    c.discovery.detail.mockResolvedValue(null);
    c.playback.following.mockResolvedValue([]);
  });
}
