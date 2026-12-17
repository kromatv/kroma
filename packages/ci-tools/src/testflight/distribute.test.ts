import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { type Asc, AscError } from './asc-client';
import type { BetaGroup } from './beta-groups';
import { feed, needsReview, settled } from './distribute';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

const group: BetaGroup = { id: 'canary', attributes: { name: 'Canary', isInternalGroup: false } };
const build = { id: 'b9', attributes: { version: '3500000', processingState: 'VALID' } };

interface World {
  newest: (typeof build)[];
  inGroup: boolean;
  states: string[];
  review?: Error;
  groupRefusals?: Error[];
}

const fakeAsc = (world: World) => {
  const posts: string[] = [];
  const answer = (path: string): unknown => {
    if (path.includes('buildBetaDetail')) {
      return { data: { attributes: { externalBuildState: world.states.shift() ?? null } } };
    }
    if (path.includes('filter%5BbetaGroups%5D')) {
      return { data: world.inGroup ? [build] : [] };
    }
    return { data: world.newest };
  };
  const asc: Asc = {
    get: async <T>(path: string, schema: z.ZodType<T>) => schema.parse(answer(path)),
    post: async (path: string) => {
      if (path === 'betaAppReviewSubmissions' && world.review) {
        throw world.review;
      }
      const refusal = path.startsWith('betaGroups/') ? world.groupRefusals?.shift() : undefined;
      if (refusal) {
        throw refusal;
      }
      posts.push(path);
    },
    create: vi.fn(),
  };
  return { asc, posts };
};

const target = { app: 'app-1', group };

const unseen = () =>
  new AscError(404, "There is no resource of type 'builds' with id 'b9'", 'POST');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('feed', () => {
  it('adds a new build to the group and sends it to Beta App Review', async () => {
    const { asc, posts } = fakeAsc({
      newest: [build],
      inGroup: false,
      states: ['READY_FOR_BETA_SUBMISSION', 'WAITING_FOR_BETA_REVIEW'],
    });

    const delivery = await feed(asc, target, 'IOS');

    expect(posts).toEqual(['betaGroups/canary/relationships/builds', 'betaAppReviewSubmissions']);
    expect(delivery).toEqual({
      platform: 'IOS',
      build: '3500000',
      added: true,
      review: 'submitted',
      state: 'WAITING_FOR_BETA_REVIEW',
    });
  });

  it('changes nothing when the group already has the newest build', async () => {
    const { asc, posts } = fakeAsc({ newest: [build], inGroup: true, states: ['IN_BETA_TESTING'] });

    const delivery = await feed(asc, target, 'TV_OS');

    expect(posts).toEqual([]);
    expect(delivery).toMatchObject({
      added: false,
      review: 'not needed',
      state: 'IN_BETA_TESTING',
    });
  });

  it('submits a build that is in the group but was never sent to review', async () => {
    const { asc, posts } = fakeAsc({
      newest: [build],
      inGroup: true,
      states: ['READY_FOR_BETA_SUBMISSION', 'IN_BETA_REVIEW'],
    });

    await feed(asc, target, 'IOS');

    expect(posts).toEqual(['betaAppReviewSubmissions']);
  });

  it('keeps the build in the group and warns when Apple refuses the submission', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const { asc } = fakeAsc({
      newest: [build],
      inGroup: false,
      states: ['READY_FOR_BETA_SUBMISSION'],
      review: new AscError(422, 'Another build is in review', 'POST betaAppReviewSubmissions'),
    });

    const delivery = await feed(asc, target, 'IOS');

    expect(delivery).toMatchObject({ added: true, review: 'refused' });
    expect(log).toHaveBeenCalledWith(
      '::warning::Beta App Review refused build 3500000: Another build is in review',
    );
  });

  it('adds a build once App Store Connect lets the group see it', async () => {
    const { asc, posts } = fakeAsc({
      newest: [build],
      inGroup: false,
      states: ['IN_BETA_TESTING'],
      groupRefusals: [unseen(), unseen()],
    });

    const delivery = await feed(asc, target, 'IOS');

    expect(posts).toEqual(['betaGroups/canary/relationships/builds']);
    expect(delivery).toMatchObject({ added: true, state: 'IN_BETA_TESTING' });
  });

  it('fails when the group never sees the build', async () => {
    const refusals = Array.from({ length: 20 }, unseen);
    const { asc, posts } = fakeAsc({
      newest: [build],
      inGroup: false,
      states: [],
      groupRefusals: refusals,
    });

    await expect(feed(asc, target, 'IOS')).rejects.toMatchObject({ status: 404 });
    expect(posts).toEqual([]);
  });

  it('fails at once on any other refusal', async () => {
    const refusals = [new AscError(409, 'Conflict', 'POST'), unseen()];
    const { asc } = fakeAsc({
      newest: [build],
      inGroup: false,
      states: [],
      groupRefusals: refusals,
    });

    await expect(feed(asc, target, 'IOS')).rejects.toMatchObject({ status: 409 });
    expect(refusals).toHaveLength(1);
  });

  it('reports a platform with no build to give', async () => {
    const { asc, posts } = fakeAsc({ newest: [], inGroup: false, states: [] });

    expect(await feed(asc, target, 'TV_OS')).toMatchObject({ build: null, added: false });
    expect(posts).toEqual([]);
  });
});

describe('needsReview', () => {
  it('is only a build ready for its beta submission', () => {
    expect(needsReview('READY_FOR_BETA_SUBMISSION')).toBe(true);
    expect(needsReview('BETA_APPROVED')).toBe(false);
    expect(needsReview(null)).toBe(false);
  });
});

const polling = (...counts: number[]) => {
  const asc: Asc = {
    get: async <T>(_path: string, schema: z.ZodType<T>) =>
      schema.parse({ data: Array.from({ length: counts.shift() ?? 0 }, () => build) }),
    post: vi.fn(),
    create: vi.fn(),
  };
  return asc;
};

describe('settled', () => {
  it('waits until Apple is processing no build of the app', async () => {
    const asc = polling(2, 1, 0);

    expect(await settled(asc, 'app-1', Date.now() + 60_000)).toBe(true);
  });

  it('gives up once the deadline has passed', async () => {
    expect(await settled(polling(1), 'app-1', Date.now() - 1)).toBe(false);
  });
});
