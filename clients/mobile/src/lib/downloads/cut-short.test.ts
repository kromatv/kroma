import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => ({ bytes: new Uint8Array(), unreadable: false }));

vi.mock('expo-file-system', () => ({
  FileMode: { ReadOnly: 'r' },
  File: class {
    open() {
      if (disk.unreadable) {
        throw new Error('EACCES');
      }
      return {
        offset: 0,
        async readBytes(this: { offset: number }, length: number) {
          return disk.bytes.slice(this.offset, this.offset + length);
        },
        close: () => undefined,
      };
    }
  },
}));

const { isCutShort } = await import('./cut-short');

const word = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

const box = (type: string, body: number[]) => [
  ...word(8 + body.length),
  ...new TextEncoder().encode(type),
  ...body,
];

const filled = (length: number) => Array.from({ length }, () => 7);

const fragment = [...box('moof', filled(16)), ...box('mdat', filled(64))];

const fragmentIndex = (size = 8 + 8 + 16) =>
  box('mfra', [...box('tfra', []), ...box('mfro', [...word(0), ...word(size)])]);

function onDisk(...parts: number[][]): number {
  disk.bytes = new Uint8Array(parts.flat());
  return disk.bytes.length;
}

beforeEach(() => {
  disk.unreadable = false;
});

describe('isCutShort', () => {
  it('passes a remux that ends on its fragment index', async () => {
    const size = onDisk(fragment, fragment, fragmentIndex());

    await expect(isCutShort('file:///docs/a.mp4', size)).resolves.toBe(false);
  });

  it('catches a remux that stopped after a whole fragment', async () => {
    const size = onDisk(fragment, fragment);

    await expect(isCutShort('file:///docs/a.mp4', size)).resolves.toBe(true);
  });

  it('catches a remux that stopped inside its fragment index', async () => {
    const size = onDisk(fragment, fragmentIndex().slice(0, 20));

    await expect(isCutShort('file:///docs/a.mp4', size)).resolves.toBe(true);
  });

  it('catches an index whose length does not lead back to its own start', async () => {
    const size = onDisk(fragment, fragmentIndex(40));

    await expect(isCutShort('file:///docs/a.mp4', size)).resolves.toBe(true);
  });

  it('catches an index longer than the whole file', async () => {
    const size = onDisk(fragmentIndex(4096));

    await expect(isCutShort('file:///docs/a.mp4', size)).resolves.toBe(true);
  });

  it('catches a file too small to hold an index', async () => {
    const size = onDisk(box('ftyp', []));

    await expect(isCutShort('file:///docs/a.mp4', size)).resolves.toBe(true);
  });

  it('does not call cut short a file it cannot read', async () => {
    const size = onDisk(fragment, fragment);
    disk.unreadable = true;

    await expect(isCutShort('file:///docs/a.mp4', size)).resolves.toBe(false);
  });
});
