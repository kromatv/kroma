import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { uploadFate } from './upload-fate';

interface Held {
  upload?: { state: string; errors?: unknown };
  build?: string;
}

const holding = ({ upload, build }: Held) => {
  const uploads = upload ? [{ attributes: { cfBundleVersion: '3675702', state: upload } }] : [];
  const builds = build ? [{ attributes: { version: '3675702', processingState: build } }] : [];
  const asked = vi.fn((path: string) => ({ data: path.startsWith('builds?') ? builds : uploads }));
  return { asked, get: async <T>(path: string, schema: z.ZodType<T>) => schema.parse(asked(path)) };
};

describe('uploadFate', () => {
  it("gives Apple's own reasons for a refused upload", async () => {
    const errors = [
      { code: '90683', description: 'Missing purpose string in Info.plist' },
      { description: 'Try again' },
    ];

    const fate = await uploadFate(
      holding({ upload: { state: 'FAILED', errors } }),
      'app-1',
      'TV_OS',
    );

    expect(fate).toEqual({
      platform: 'TV_OS',
      upload: '3675702 FAILED',
      build: 'none',
      refusal:
        'Apple refused TV_OS build 3675702: 90683: Missing purpose string in Info.plist; Try again',
    });
  });

  it('counts a build Apple calls invalid as refused, though its upload is complete', async () => {
    const asc = holding({ upload: { state: 'COMPLETE' }, build: 'INVALID' });

    const fate = await uploadFate(asc, 'app-1', 'IOS');

    expect(fate.refusal).toBe('Apple refused IOS build 3675702: no reason given');
    expect(fate.upload).toBe('3675702 COMPLETE');
    expect(fate.build).toBe('3675702 INVALID');
  });

  it.each([['COMPLETE'], ['PROCESSING'], ['AWAITING_UPLOAD']])(
    'sees no refusal in an upload that is %s',
    async (state) => {
      const fate = await uploadFate(holding({ upload: { state } }), 'app-1', 'IOS');

      expect(fate.refusal).toBeNull();
    },
  );

  it('asks for the newest of the platform, whatever its state', async () => {
    const asc = holding({});

    const fate = await uploadFate(asc, 'app-1', 'TV_OS');

    expect(fate).toEqual({ platform: 'TV_OS', upload: 'none', build: 'none', refusal: null });
    expect(asc.asked.mock.calls.map(([path]) => decodeURIComponent(path))).toEqual([
      'apps/app-1/buildUploads?filter[platform]=TV_OS&sort=-uploadedDate&limit=1',
      'builds?filter[app]=app-1&filter[preReleaseVersion.platform]=TV_OS&sort=-uploadedDate&limit=1',
    ]);
  });
});
