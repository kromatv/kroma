// The on-disk side of offline downloads. `sweepOrphans` deserves the most
// care: it deletes, runs unattended at startup, and the files it walks can be
// multi-gigabyte downloads a viewer chose to keep.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Typed with the real signatures, so the assertions below can read the
// arguments each call was made with.
const fs = vi.hoisted(() => ({
  documentDirectory: 'file:///docs/',
  getInfoAsync: vi.fn(async (_uri: string): Promise<{ exists: boolean }> => ({ exists: true })),
  makeDirectoryAsync: vi.fn(async (_uri: string, _opts?: unknown) => undefined),
  readAsStringAsync: vi.fn(async (_uri: string) => '[]'),
  writeAsStringAsync: vi.fn(async (_uri: string, _contents: string) => undefined),
  readDirectoryAsync: vi.fn(async (_uri: string): Promise<string[]> => []),
  deleteAsync: vi.fn(async (_uri: string, _opts?: unknown) => undefined),
}));

vi.mock('expo-file-system/legacy', () => fs);

const {
  DIR,
  currentPath,
  deleteEntryFiles,
  ensureDir,
  mediaPath,
  readIndex,
  readPaused,
  readWanted,
  sweepOrphans,
  writeIndex,
  writePaused,
  writeWanted,
} = await import('./store');

const OLD = 'file:///var/mobile/Containers/Data/Application/OLD/Documents/kroma-downloads/';

// The shape sweepOrphans reads: a media file plus whatever sidecars it owns.
const entry = (id: string, extras: { subs?: string[]; sprite?: string } = {}, root = DIR) =>
  ({
    itemId: id,
    fileUri: `${root}${id}.mp4`,
    ...(extras.subs
      ? { subs: extras.subs.map((p, i) => ({ index: i, language: null, path: p })) }
      : null),
    ...(extras.sprite ? { storyboard: { spritePath: extras.sprite } } : null),
  }) as never;

// Everything deleteAsync was asked to remove, in call order.
const deleted = () => fs.deleteAsync.mock.calls.map(([uri]) => uri);

beforeEach(() => {
  for (const fn of Object.values(fs)) {
    if (typeof fn !== 'string') {
      fn.mockClear();
    }
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('mediaPath', () => {
  it('puts the media beside the manifest, named for its item', () => {
    expect(mediaPath('abc', 'mp4')).toBe(`${DIR}abc.mp4`);
  });
});

describe('currentPath', () => {
  it('finds a file an earlier build stored under the folder iOS has since moved', () => {
    expect(currentPath(`${OLD}abc.mp4`)).toBe(`${DIR}abc.mp4`);
  });
});

describe('readIndex', () => {
  it('parses the manifest', async () => {
    fs.readAsStringAsync.mockResolvedValueOnce(JSON.stringify([entry('a')]));
    await expect(readIndex()).resolves.toEqual([entry('a')]);
  });

  it('reads every path an earlier build stored under this launch’s folder', async () => {
    const stored = {
      itemId: 'a',
      fileUri: `${OLD}a.mp4`,
      subs: [{ index: 0, language: 'fre', path: `${OLD}a.e0.vtt` }],
      storyboard: { manifest: {}, spritePath: `${OLD}a.sb.img` },
    };
    fs.readAsStringAsync.mockResolvedValueOnce(JSON.stringify([stored]));

    const [read] = await readIndex();

    expect(read?.fileUri).toBe(`${DIR}a.mp4`);
    expect(read?.subs?.map((sub) => sub.path)).toEqual([`${DIR}a.e0.vtt`]);
    expect(read?.storyboard?.spritePath).toBe(`${DIR}a.sb.img`);
  });

  it('leaves out a download whose media file is gone', async () => {
    fs.readAsStringAsync.mockResolvedValueOnce(JSON.stringify([entry('gone'), entry('kept')]));
    fs.getInfoAsync.mockResolvedValueOnce({ exists: false });

    const read = await readIndex();

    expect(read.map((e) => e.itemId)).toEqual(['kept']);
  });

  it('keeps a download whose file it could not look at', async () => {
    fs.readAsStringAsync.mockResolvedValueOnce(JSON.stringify([entry('a')]));
    fs.getInfoAsync.mockRejectedValueOnce(new Error('EACCES'));

    await expect(readIndex()).resolves.toEqual([entry('a')]);
  });

  it('reads as empty when the manifest is missing or corrupt', async () => {
    fs.readAsStringAsync.mockRejectedValueOnce(new Error('ENOENT'));
    await expect(readIndex()).resolves.toEqual([]);
    fs.readAsStringAsync.mockResolvedValueOnce('{not json');
    await expect(readIndex()).resolves.toEqual([]);
  });
});

describe('writeIndex', () => {
  it('creates the directory before writing into it', async () => {
    await writeIndex([]);
    expect(fs.makeDirectoryAsync).toHaveBeenCalled();
    expect(fs.writeAsStringAsync).toHaveBeenCalled();
  });
});

describe('ensureDir', () => {
  it('says nothing about a directory that already exists', async () => {
    fs.makeDirectoryAsync.mockRejectedValueOnce(new Error('EEXIST'));
    await expect(ensureDir()).resolves.toBeUndefined();
  });
});

describe('the wanted list', () => {
  it('round-trips the titles still waiting for a transfer', async () => {
    await writeWanted([{ id: 'itm_1' }] as never);
    const [uri, contents] = fs.writeAsStringAsync.mock.calls.at(-1) ?? [];
    expect(uri).toBe(`${DIR}wanted.json`);

    fs.readAsStringAsync.mockResolvedValueOnce(contents ?? '');
    await expect(readWanted()).resolves.toEqual([{ id: 'itm_1' }]);
  });

  it('creates the directory before writing into it', async () => {
    await writeWanted([]);
    expect(fs.makeDirectoryAsync).toHaveBeenCalled();
  });

  it('reads as empty when the list is missing or corrupt', async () => {
    fs.readAsStringAsync.mockRejectedValueOnce(new Error('ENOENT'));
    await expect(readWanted()).resolves.toEqual([]);
    fs.readAsStringAsync.mockResolvedValueOnce('{not json');
    await expect(readWanted()).resolves.toEqual([]);
  });
});

describe('the paused list', () => {
  it('round-trips the titles the viewer paused', async () => {
    await writePaused(['itm_1']);
    const [uri, contents] = fs.writeAsStringAsync.mock.calls.at(-1) ?? [];
    expect(uri).toBe(`${DIR}paused.json`);

    fs.readAsStringAsync.mockResolvedValueOnce(contents ?? '');
    await expect(readPaused()).resolves.toEqual(['itm_1']);
  });

  it('reads as empty when the list is missing or holds something else', async () => {
    fs.readAsStringAsync.mockRejectedValueOnce(new Error('ENOENT'));
    await expect(readPaused()).resolves.toEqual([]);
    fs.readAsStringAsync.mockResolvedValueOnce('[1, 2]');
    await expect(readPaused()).resolves.toEqual([]);
  });
});

describe('sweepOrphans', () => {
  it('reclaims a file no entry claims', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['keep.mp4', 'orphan.mp4']);
    await sweepOrphans([entry('keep')]);
    expect(deleted()).toEqual([`${DIR}orphan.mp4`]);
  });

  it('never touches the manifests themselves', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['index.json', 'wanted.json', 'paused.json']);
    await sweepOrphans([]);
    expect(deleted()).toEqual([]);
  });

  it('keeps an entry’s sidecars, not just its media', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['a.mp4', 'a.en.vtt', 'a.sprite.jpg', 'stray.bin']);
    await sweepOrphans([entry('a', { subs: [`${DIR}a.en.vtt`], sprite: `${DIR}a.sprite.jpg` })]);
    expect(deleted()).toEqual([`${DIR}stray.bin`]);
  });

  // `live` exists because a transfer still running has no index entry yet;
  // without it, deleting the partial file mid-flight destroys a download in
  // progress.
  it('spares an in-flight transfer and the Android .tmp it stages through', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['live.mp4', 'live.mp4.tmp', 'dead.mp4']);
    await sweepOrphans([], [`${DIR}live.mp4`]);
    expect(deleted()).toEqual([`${DIR}dead.mp4`]);
  });

  it('spares the files of a download an earlier build stored under iOS’s old folder', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['a.mp4', 'a.e0.vtt', 'live.mp4', 'stray.bin']);

    await sweepOrphans([entry('a', { subs: [`${OLD}a.e0.vtt`] }, OLD)], [`${OLD}live.mp4`]);

    expect(deleted()).toEqual([`${DIR}stray.bin`]);
  });

  it('does nothing when the directory cannot be read', async () => {
    fs.readDirectoryAsync.mockRejectedValueOnce(new Error('ENOENT'));
    await expect(sweepOrphans([])).resolves.toBeUndefined();
    expect(deleted()).toEqual([]);
  });

  it('keeps reclaiming after a file it cannot remove', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['locked.mp4', 'orphan.mp4']);
    fs.deleteAsync.mockRejectedValueOnce(new Error('EBUSY'));
    await expect(sweepOrphans([])).resolves.toBeUndefined();
    expect(deleted()).toEqual([`${DIR}locked.mp4`, `${DIR}orphan.mp4`]);
  });
});

describe('deleteEntryFiles', () => {
  it('removes the media and every sidecar it owns', async () => {
    await deleteEntryFiles(entry('a', { subs: [`${DIR}a.en.vtt`], sprite: `${DIR}a.sprite.jpg` }));
    expect(deleted().sort()).toEqual(
      [`${DIR}a.en.vtt`, `${DIR}a.mp4`, `${DIR}a.sprite.jpg`].sort(),
    );
  });

  it('removes an entry that owns nothing but its media', async () => {
    await deleteEntryFiles(entry('a'));
    expect(deleted()).toEqual([`${DIR}a.mp4`]);
  });

  it('does not throw when a file cannot be removed', async () => {
    fs.deleteAsync.mockRejectedValueOnce(new Error('EBUSY'));
    await expect(deleteEntryFiles(entry('a'))).resolves.toBeUndefined();
  });
});
