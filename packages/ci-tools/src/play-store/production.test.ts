import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { ApiError } from '../json-call';
import { TempRoot } from '../temp-root.fixture';
import type { Play } from './play-client';
import { release, underReview } from './production';

const repo = new TempRoot();

beforeAll(() => {
  repo.write({ 'mobile.aab': 'phone bytes', 'tv.aab': 'tv bytes' });
});

afterAll(() => {
  repo.empty();
});

function fakePlay(there: number[], uploaded: () => unknown) {
  const calls: unknown[][] = [];
  const play: Play = {
    get: async <T>(path: string, schema: z.ZodType<T>) => {
      calls.push(['GET', path]);
      return schema.parse(
        there.length > 0 ? { bundles: there.map((v) => ({ versionCode: v })) } : {},
      );
    },
    post: async <T>(path: string, schema: z.ZodType<T>) => {
      calls.push(['POST', path]);
      return schema.parse({ id: 'e1' });
    },
    put: async (path, body) => {
      calls.push(['PUT', path, body]);
    },
    upload: async <T>(path: string, file: Buffer, schema: z.ZodType<T>) => {
      calls.push(['UPLOAD', path, file.toString()]);
      return schema.parse(uploaded());
    },
  };
  return { play, calls };
}

const phone = {
  track: 'production',
  versionCode: 10,
  file: repo.at('mobile.aab'),
  name: 'KROMA 1.2.3 mobile',
  notes: [{ locale: 'en-US', text: 'News' }],
};

const tv = {
  track: 'tv:production',
  versionCode: 11,
  file: repo.at('tv.aab'),
  name: 'KROMA 1.2.3 Android TV',
  notes: [{ locale: 'fr-FR', text: 'Nouveautés' }],
};

const trackOf = (track: string, versionCode: string, more: object) => ({
  track,
  releases: [{ versionCodes: [versionCode], status: 'completed', ...more }],
});

describe('release', () => {
  it('gives both bundles to everyone in one edit, and sends only the one Google does not have', async () => {
    const { play, calls } = fakePlay([10], () => ({ versionCode: 11 }));

    await release(play, [phone, tv]);

    expect(calls).toEqual([
      ['POST', 'edits'],
      ['GET', 'edits/e1/bundles'],
      [
        'PUT',
        'edits/e1/tracks/production',
        trackOf('production', '10', {
          name: 'KROMA 1.2.3 mobile',
          releaseNotes: [{ language: 'en-US', text: 'News' }],
        }),
      ],
      ['GET', 'edits/e1/bundles'],
      ['UPLOAD', 'edits/e1/bundles', 'tv bytes'],
      [
        'PUT',
        'edits/e1/tracks/tv%3Aproduction',
        trackOf('tv:production', '11', {
          name: 'KROMA 1.2.3 Android TV',
          releaseNotes: [{ language: 'fr-FR', text: 'Nouveautés' }],
        }),
      ],
      ['POST', 'edits/e1:commit'],
    ]);
  });

  it('goes on when Google says it had the bundle before', async () => {
    const { play, calls } = fakePlay([], () => {
      throw new ApiError(403, 'Version code 10 has already been used.', 'POST bundles');
    });

    await release(play, [phone]);

    expect(calls.at(-1)).toEqual(['POST', 'edits/e1:commit']);
  });

  it.each([
    [new ApiError(403, 'The caller does not have permission', 'POST bundles')],
    [new ApiError(400, 'Version code 10 has already been used.', 'POST bundles')],
    [new Error('network down')],
  ])('commits nothing after %s', async (refused) => {
    const { play, calls } = fakePlay([], () => {
      throw refused;
    });

    await expect(release(play, [phone])).rejects.toThrow(refused);
    expect(calls.at(-1)?.[0]).toBe('UPLOAD');
  });

  it('refuses a file that holds another build', async () => {
    const { play } = fakePlay([], () => ({ versionCode: 9 }));

    await expect(release(play, [phone])).rejects.toThrow(/mobile\.aab holds 9, not 10/);
  });
});

const answering = (states: (string | undefined)[]) => {
  const asked: string[] = [];
  const play: Play = {
    ...fakePlay([], () => ({})).play,
    get: async <T>(path: string, schema: z.ZodType<T>) => {
      asked.push(path);
      return schema.parse({ releases: states.map((s) => ({ releaseLifecycleState: s })) });
    },
  };
  return { play, asked };
};

describe('underReview', () => {
  it.each([['RELEASE_LIFECYCLE_STATE_IN_REVIEW'], ['RELEASE_LIFECYCLE_STATE_QUEUED']])(
    'is true for %s',
    async (state) => {
      const { play, asked } = answering(['RELEASE_LIFECYCLE_STATE_PUBLISHED', state]);

      expect(await underReview(play, 'tv:production')).toBe(true);
      expect(asked).toEqual(['tracks/tv%3Aproduction/releases']);
    },
  );

  it('is false once everything is public, and on an empty track', async () => {
    const published = answering(['RELEASE_LIFECYCLE_STATE_PUBLISHED', undefined]);

    expect(await underReview(published.play, 'production')).toBe(false);
    expect(await underReview(fakePlay([], () => ({})).play, 'production')).toBe(false);
  });
});
