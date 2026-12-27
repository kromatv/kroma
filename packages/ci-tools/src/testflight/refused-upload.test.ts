import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { refusedUpload } from './refused-upload';

const answering = (...states: { state: string; errors?: unknown }[]) => {
  const asked = vi.fn((_path: string) => ({
    data: states.map((state) => ({ attributes: { cfBundleVersion: '3675702', state } })),
  }));
  return { asked, get: async <T>(path: string, schema: z.ZodType<T>) => schema.parse(asked(path)) };
};

describe('refusedUpload', () => {
  it("gives Apple's own reasons for the newest upload of the platform", async () => {
    const asc = answering({
      state: 'FAILED',
      errors: [
        { code: '90683', description: 'Missing purpose string in Info.plist' },
        { description: 'Try again' },
      ],
    });

    const refused = await refusedUpload(asc, 'app-1', 'TV_OS');

    expect(refused).toBe(
      'Apple refused TV_OS build 3675702: 90683: Missing purpose string in Info.plist; Try again',
    );
    expect(decodeURIComponent(asc.asked.mock.calls[0]?.[0] ?? '')).toBe(
      'apps/app-1/buildUploads?filter[platform]=TV_OS&sort=-uploadedDate&limit=1',
    );
  });

  it('says when Apple gave no reason', async () => {
    const refused = await refusedUpload(answering({ state: 'FAILED' }), 'app-1', 'IOS');

    expect(refused).toBe('Apple refused IOS build 3675702: no reason given');
  });

  it.each([['COMPLETE'], ['PROCESSING'], ['AWAITING_UPLOAD']])(
    'has nothing to say of an upload that is %s',
    async (state) => {
      expect(await refusedUpload(answering({ state }), 'app-1', 'IOS')).toBeNull();
    },
  );

  it('has nothing to say of a platform with no upload', async () => {
    expect(await refusedUpload(answering(), 'app-1', 'TV_OS')).toBeNull();
  });
});
