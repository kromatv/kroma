import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import type { Asc } from './asc-client';
import { crashesReport, testerCrashes } from './tester-crashes';

const LISTED = {
  data: [
    {
      id: 'c-new',
      attributes: {
        createdDate: '2026-12-21T18:00:00Z',
        appPlatform: 'IOS',
        deviceModel: 'iPhone16,2',
        osVersion: '26.2',
      },
      relationships: { build: { data: { id: 'b-1' } } },
    },
    {
      id: 'c-bare',
      attributes: { createdDate: '2026-12-20T09:00:00Z' },
    },
    {
      id: 'c-old',
      attributes: { createdDate: '2026-11-01T00:00:00Z', appPlatform: 'IOS' },
    },
  ],
  included: [{ id: 'b-1', attributes: { version: '3667216' } }],
};

const LOGS: Readonly<Record<string, string | null>> = {
  'betaFeedbackCrashSubmissions/c-new/crashLog': 'Exception Type: EXC_CRASH (SIGABRT)',
  'betaFeedbackCrashSubmissions/c-bare/crashLog': null,
};

function answer(path: string): Promise<unknown> {
  if (path.startsWith('apps/app-1/betaFeedbackCrashSubmissions?')) {
    return Promise.resolve(LISTED);
  }
  return Promise.resolve({ data: { attributes: { logText: LOGS[path] } } });
}

function apple() {
  const asked: string[] = [];
  const asc: Asc = {
    get: async <T>(path: string, schema: z.ZodType<T>) => {
      asked.push(path);
      return schema.parse(await answer(path));
    },
    post: vi.fn(() => Promise.resolve()),
    create: vi.fn(() => Promise.reject(new Error('not used'))),
  };
  return { asc, asked };
}

describe('testerCrashes', () => {
  it('lists the crashes shared since the cutoff with their build and log', async () => {
    const crashes = await testerCrashes(apple().asc, 'app-1', Date.parse('2026-12-14T00:00:00Z'));

    expect(crashes).toEqual([
      {
        at: '2026-12-21T18:00:00Z',
        platform: 'IOS',
        build: '3667216',
        device: 'iPhone16,2',
        os: '26.2',
        digest: ['Exception Type: EXC_CRASH (SIGABRT)'],
      },
      { at: '2026-12-20T09:00:00Z', platform: '?', build: '?', device: '?', os: '?', digest: [] },
    ]);
  });

  it('asks for no tester email or comment, newest first', async () => {
    const { asc, asked } = apple();

    await testerCrashes(asc, 'app-1', Date.now());

    const params = new URLSearchParams(asked[0]?.split('?')[1]);
    expect(params.get('fields[betaFeedbackCrashSubmissions]')).toBe(
      'createdDate,appPlatform,deviceModel,osVersion,build',
    );
    expect(params.get('sort')).toBe('-createdDate');
    expect(asked).toHaveLength(1);
  });
});

describe('crashesReport', () => {
  it('writes one block per crash under a count', () => {
    const crash = {
      at: '2026-12-21T18:00:00Z',
      platform: 'IOS',
      build: '7',
      device: 'iPhone16,2',
      os: '26.2',
      digest: ['Exception Type: EXC_CRASH'],
    };

    expect(crashesReport([crash], 3)).toBe(
      [
        '### TestFlight crashes shared in the last 3 days: 1',
        '#### 2026-12-21T18:00:00Z, IOS build 7, iPhone16,2, 26.2\n```text\nException Type: EXC_CRASH\n```',
        '',
      ].join('\n\n'),
    );
  });

  it('says there were none', () => {
    expect(crashesReport([], 7)).toBe('### TestFlight crashes shared in the last 7 days: 0\n\n');
  });
});
