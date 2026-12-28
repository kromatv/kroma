import { mediaItem } from '@kromatv/client/test';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  '#mobile/lib/phone-folders',
  async () => (await import('#mobile/lib/phone-folders.fixture')).plainFolders,
);
vi.mock(
  'expo-file-system/legacy',
  async () => (await import('#mobile/lib/offline/fake-disk.fixture')).fakeFileSystem,
);

const { disk, fakeFileSystem: fs } = await import('#mobile/lib/offline/fake-disk.fixture');
const { shelve } = await import('./film-shelf');
const { DIR, currentPath, ensureDir, mediaPath } = await import('./paths');
const {
  deleteEntryFiles,
  readIndex,
  readPaused,
  readWanted,
  sweepOrphans,
  writeIndex,
  writePaused,
  writeWanted,
} = await import('./store');

const OLD = 'file:///var/mobile/Containers/Data/Application/OLD/Documents/kroma-downloads/';

const entry = (id: string, extras: { subs?: string[]; sprite?: string } = {}, root = DIR) =>
  ({
    itemId: id,
    fileUri: `${root}${id}.mp4`,
    ...(extras.subs
      ? { subs: extras.subs.map((p, i) => ({ index: i, language: null, path: p })) }
      : null),
    ...(extras.sprite ? { storyboard: { spritePath: extras.sprite } } : null),
  }) as never;

const deleted = () => fs.deleteAsync.mock.calls.map(([uri]) => uri);

describe('a video just downloaded', () => {
  it('stays where it is on a phone that lists none of its files', async () => {
    await expect(shelve(mediaItem('heat'), `${DIR}heat.mp4`)).resolves.toBe(`${DIR}heat.mp4`);
  });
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

const onDisk = (name: string, list: unknown) => {
  disk.files.set(`${DIR}${name}`, JSON.stringify(list));
};

const downloaded = (...ids: string[]) => {
  for (const id of ids) {
    disk.files.set(`${DIR}${id}.mp4`, 'film');
  }
};

afterEach(() => {
  disk.files.clear();
});

describe('readIndex', () => {
  it('answers the downloads it was given', async () => {
    downloaded('a');

    await writeIndex([entry('a')]);

    await expect(readIndex()).resolves.toEqual([entry('a')]);
  });

  it('reads every path an earlier build stored under this launch’s folder', async () => {
    downloaded('a');
    onDisk('index.json', [
      {
        itemId: 'a',
        fileUri: `${OLD}a.mp4`,
        subs: [{ index: 0, language: 'fre', path: `${OLD}a.e0.vtt` }],
        storyboard: { manifest: {}, spritePath: `${OLD}a.sb.img` },
      },
    ]);

    const [read] = await readIndex();

    expect(read?.fileUri).toBe(`${DIR}a.mp4`);
    expect(read?.subs?.map((sub) => sub.path)).toEqual([`${DIR}a.e0.vtt`]);
    expect(read?.storyboard?.spritePath).toBe(`${DIR}a.sb.img`);
  });

  it('leaves out a download whose media file is gone', async () => {
    downloaded('kept');
    onDisk('index.json', [entry('gone'), entry('kept')]);

    const read = await readIndex();

    expect(read.map((e) => e.itemId)).toEqual(['kept']);
  });

  it('keeps a download whose file it could not look at', async () => {
    onDisk('index.json', [entry('a')]);
    fs.getInfoAsync.mockResolvedValueOnce({ exists: true });
    fs.getInfoAsync.mockRejectedValueOnce(new Error('EACCES'));

    await expect(readIndex()).resolves.toEqual([entry('a')]);
  });

  it('holds nothing on a phone that never downloaded', async () => {
    await expect(readIndex()).resolves.toEqual([]);
  });

  it('refuses to pass a list it cannot read for an empty one', async () => {
    disk.files.set(`${DIR}index.json`, '[{"itemId":');

    await expect(readIndex()).rejects.toThrow(SyntaxError);
  });
});

describe('ensureDir', () => {
  it('says nothing about a directory that already exists', async () => {
    fs.makeDirectoryAsync.mockRejectedValueOnce(new Error('EEXIST'));

    await expect(ensureDir()).resolves.toBeUndefined();
  });
});

describe('the lists beside the index', () => {
  it('hold the titles still waiting for a transfer', async () => {
    await writeWanted([{ id: 'itm_1' }] as never);

    await expect(readWanted()).resolves.toEqual([{ id: 'itm_1' }]);
  });

  it('hold the titles the viewer paused', async () => {
    await writePaused(['itm_1']);

    await expect(readPaused()).resolves.toEqual(['itm_1']);
  });

  it.each(['{not json', '[1, 2]'])('pause nothing when the list says %s', async (text) => {
    disk.files.set(`${DIR}paused.json`, text);

    await expect(readPaused()).resolves.toEqual([]);
  });

  it('want nothing when the list is cut short', async () => {
    disk.files.set(`${DIR}wanted.json`, '[{"id":');

    await expect(readWanted()).resolves.toEqual([]);
  });
});

describe('sweepOrphans', () => {
  it('reclaims a file no entry claims', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['keep.mp4', 'orphan.mp4']);
    await sweepOrphans([entry('keep')]);
    expect(deleted()).toEqual([`${DIR}orphan.mp4`]);
  });

  it('never touches the lists themselves, nor one being written', async () => {
    const lists = ['index.json', 'wanted.json', 'paused.json'];
    fs.readDirectoryAsync.mockResolvedValueOnce(lists.flatMap((name) => [name, `draft.${name}`]));

    await sweepOrphans([]);

    expect(deleted()).toEqual([]);
  });

  it('keeps an entry’s sidecars, not just its media', async () => {
    fs.readDirectoryAsync.mockResolvedValueOnce(['a.mp4', 'a.en.vtt', 'a.sprite.jpg', 'stray.bin']);
    await sweepOrphans([entry('a', { subs: [`${DIR}a.en.vtt`], sprite: `${DIR}a.sprite.jpg` })]);
    expect(deleted()).toEqual([`${DIR}stray.bin`]);
  });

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
    expect(deleted().sort((one, other) => one.localeCompare(other))).toEqual([
      `${DIR}a.en.vtt`,
      `${DIR}a.mp4`,
      `${DIR}a.sprite.jpg`,
    ]);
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
