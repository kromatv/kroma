import { describe, expect, it, vi } from 'vitest';
import { withoutQuietLock } from './lock';

const MANIFEST = 'packages/app/package.json';

const LINK = [
  '--- a/bun.lock',
  '+++ b/bun.lock',
  '@@ -540,6 +540,7 @@',
  '       "dependencies": {',
  '+        "@kromatv/site-meta": "workspace:*",',
  '         "@kromatv/ui": "workspace:*",',
].join('\n');

describe('withoutQuietLock', () => {
  it('leaves out a lock that only says what a workspace asks for', async () => {
    const files = await withoutQuietLock(['bun.lock', MANIFEST], () => LINK);

    expect(files).toEqual([MANIFEST]);
  });

  it.each([
    ['a package moves', '-    "zod": ["zod@4.3.0", "", {}, "sha512-a"],'],
    ['a package comes in', '+    "zod": ["zod@4.4.0", "", {}, "sha512-b"],'],
    ['a patch changes', '+    "expo-video@58.0.14": "patches/expo-video@58.0.14.patch",'],
    ['a workspace is new', '+    "packages/new": {'],
    ['the format changes', '-  "lockfileVersion": 1,'],
  ])('keeps the lock when %s', async (_case, line) => {
    const files = await withoutQuietLock(['bun.lock', MANIFEST], () => `${LINK}\n${line}`);

    expect(files).toEqual(['bun.lock', MANIFEST]);
  });

  it('keeps the lock when its diff is not known', async () => {
    const files = await withoutQuietLock(['bun.lock', MANIFEST], () => '');

    expect(files).toEqual(['bun.lock', MANIFEST]);
  });

  it('keeps a lock that changed alone, so that something checks it', async () => {
    const files = await withoutQuietLock(['bun.lock'], () => LINK);

    expect(files).toEqual(['bun.lock']);
  });

  it('asks for no diff when the lock did not change', async () => {
    const diffOf = vi.fn(() => LINK);

    const files = await withoutQuietLock([MANIFEST], diffOf);

    expect(files).toEqual([MANIFEST]);
    expect(diffOf).not.toHaveBeenCalled();
  });
});
