import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { sentUploads, uploadFate } from './upload-fate';

const holding = (...states: { state: string; errors?: unknown }[]) => {
  const asked = vi.fn((_path: string) => ({
    data: states.map((state) => ({ attributes: { cfBundleVersion: '3675702', state } })),
  }));
  return { asked, get: async <T>(path: string, schema: z.ZodType<T>) => schema.parse(asked(path)) };
};

describe('uploadFate', () => {
  it("gives Apple's own reasons for a refused upload", async () => {
    const errors = [
      { code: '90683', description: 'Missing purpose string in Info.plist' },
      { description: 'Try again' },
    ];

    const fate = await uploadFate(holding({ state: 'FAILED', errors }), 'app-1', 'TV_OS');

    expect(fate).toEqual({
      platform: 'TV_OS',
      upload: '3675702 FAILED',
      refusal:
        'Apple refused TV_OS build 3675702: 90683: Missing purpose string in Info.plist; Try again',
    });
  });

  it('says when Apple gave no reason', async () => {
    const fate = await uploadFate(holding({ state: 'FAILED' }), 'app-1', 'IOS');

    expect(fate.refusal).toBe('Apple refused IOS build 3675702: no reason given');
  });

  it.each([['COMPLETE'], ['PROCESSING']])(
    'sees no refusal in an upload that is %s',
    async (state) => {
      const fate = await uploadFate(holding({ state }), 'app-1', 'IOS');

      expect(fate).toEqual({ platform: 'IOS', upload: `3675702 ${state}`, refusal: null });
    },
  );

  it('asks for the highest number that was really sent', async () => {
    const asc = holding();

    const fate = await uploadFate(asc, 'app-1', 'TV_OS');

    expect(fate).toEqual({ platform: 'TV_OS', upload: 'none', refusal: null });
    expect(decodeURIComponent(asc.asked.mock.calls[0]?.[0] ?? '')).toBe(
      'apps/app-1/buildUploads?filter[platform]=TV_OS&filter[state]=PROCESSING,FAILED,COMPLETE&sort=-cfBundleVersion&limit=200',
    );
  });
});

describe('sentUploads', () => {
  it('lists the uploads of one version from the highest number down', async () => {
    const asc = holding({ state: 'FAILED' }, { state: 'COMPLETE' });

    const uploads = await sentUploads(asc, { app: 'app-1', platform: 'IOS', version: '1.2.3' });

    expect(uploads).toEqual([
      {
        build: '3675702',
        state: 'FAILED',
        refusal: 'Apple refused IOS build 3675702: no reason given',
      },
      { build: '3675702', state: 'COMPLETE', refusal: null },
    ]);
    expect(decodeURIComponent(asc.asked.mock.calls[0]?.[0] ?? '')).toBe(
      'apps/app-1/buildUploads?filter[platform]=IOS&filter[cfBundleShortVersionString]=1.2.3&filter[state]=PROCESSING,FAILED,COMPLETE&sort=-cfBundleVersion&limit=200',
    );
  });
});
