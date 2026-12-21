import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { type Asc, AscError } from './asc-client';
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

const LINKS: Readonly<Record<string, string | null>> = {
  'betaFeedbackCrashSubmissions/c-new/relationships/crashLog': 'log-new',
  'betaFeedbackCrashSubmissions/c-bare/relationships/crashLog': null,
  'betaFeedbackCrashSubmissions/c-lost/relationships/crashLog': 'log-lost',
};

const LOGS: Readonly<Record<string, string | null>> = {
  'betaCrashLogs/log-new': 'Exception Type: EXC_CRASH (SIGABRT)',
};

function answer(path: string, listed: object): Promise<unknown> {
  if (path.startsWith('apps/app-1/betaFeedbackCrashSubmissions?')) {
    return Promise.resolve(listed);
  }
  if (path in LINKS) {
    const id = LINKS[path];
    return Promise.resolve({ data: id ? { type: 'betaCrashLogs', id } : null });
  }
  if (path in LOGS) {
    return Promise.resolve({ data: { attributes: { logText: LOGS[path] } } });
  }
  return Promise.reject(new AscError(404, 'no such resource', `GET ${path}`));
}

function apple(listed: object = LISTED) {
  const asked: string[] = [];
  const asc: Asc = {
    get: async <T>(path: string, schema: z.ZodType<T>) => {
      asked.push(path);
      return schema.parse(await answer(path, listed));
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

  it('reads a log through its own id', async () => {
    const { asc, asked } = apple();

    await testerCrashes(asc, 'app-1', Date.parse('2026-12-21T00:00:00Z'));

    expect(asked.slice(1)).toEqual([
      'betaFeedbackCrashSubmissions/c-new/relationships/crashLog',
      'betaCrashLogs/log-new',
    ]);
  });

  it('says which log it could not read and goes on with the others', async () => {
    const lost = { id: 'c-lost', attributes: { createdDate: '2026-12-21T19:00:00Z' } };
    const { asc } = apple({ ...LISTED, data: [lost, ...LISTED.data] });

    const crashes = await testerCrashes(asc, 'app-1', Date.parse('2026-12-21T00:00:00Z'));

    expect(crashes.map(({ digest }) => digest)).toEqual([
      ['No crash log: App Store Connect answered 404.'],
      ['Exception Type: EXC_CRASH (SIGABRT)'],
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
