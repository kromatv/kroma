import { afterEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ documents: '' }));

vi.mock(
  'expo-file-system',
  async () => (await import('./offline/fake-folders.fixture')).fakeFolders,
);
vi.mock('expo-file-system/legacy', () => ({
  get documentDirectory() {
    return phone.documents;
  },
}));

await import('expo-file-system');
const { disk } = await import('./offline/fake-disk.fixture');

const HOME = 'file:///var/mobile/Containers/Data/Application/NEW/';
const IPHONE = `${HOME}Documents/`;
const KEPT = `${HOME}Library/Application%20Support/`;
const ANDROID = 'file:///data/user/0/tv.kroma.app/files/';

async function phoneHolding(documents: string, files: Record<string, string> = {}) {
  phone.documents = documents;
  disk.files = new Map(Object.entries(files));
  vi.resetModules();
  return import('./phone-folders');
}

const held = () => Object.fromEntries(disk.files);

afterEach(() => {
  disk.locked = false;
});

describe('on an iPhone', () => {
  it('lists Documents, and keeps the app’s own folders out of it', async () => {
    const { listedFolder, privateFolder } = await phoneHolding(IPHONE);

    expect(listedFolder).toBe(IPHONE);
    expect(privateFolder('kroma')).toBe(`${KEPT}kroma/`);
  });

  it('brings in what an earlier build left in Documents, and nothing else', async () => {
    const { privateFolder } = await phoneHolding(IPHONE, {
      [`${IPHONE}kroma-offline/anna/user.json`]: 'anna',
      [`${IPHONE}kroma-offline/queries.log`]: 'reads',
      [`${IPHONE}Heat.mp4`]: 'film',
    });

    privateFolder('kroma-offline');

    expect(held()).toEqual({
      [`${KEPT}kroma-offline/anna/user.json`]: 'anna',
      [`${KEPT}kroma-offline/queries.log`]: 'reads',
      [`${IPHONE}Heat.mp4`]: 'film',
    });
  });

  it('adds what turns up later in Documents, and keeps its own copy of what it has', async () => {
    const { privateFolder } = await phoneHolding(IPHONE, {
      [`${KEPT}kroma-downloads/index.json`]: 'new',
      [`${IPHONE}kroma-downloads/index.json`]: 'old',
      [`${IPHONE}kroma-downloads/late.mp4`]: 'film',
    });

    privateFolder('kroma-downloads');

    expect(held()).toEqual({
      [`${KEPT}kroma-downloads/index.json`]: 'new',
      [`${KEPT}kroma-downloads/late.mp4`]: 'film',
    });
  });

  it('goes on with the old folder for as long as it cannot be moved', async () => {
    const { privateFolder } = await phoneHolding(IPHONE, {
      [`${IPHONE}kroma/kroma-prefs.json`]: 'theme',
    });
    disk.locked = true;

    const whileLocked = privateFolder('kroma');
    disk.locked = false;
    const after = privateFolder('kroma');

    expect(whileLocked).toBe(`${IPHONE}kroma/`);
    expect(after).toBe(`${KEPT}kroma/`);
    expect(held()).toEqual({ [`${KEPT}kroma/kroma-prefs.json`]: 'theme' });
  });

  it('stays in its own folder when only a late file cannot be moved', async () => {
    const { privateFolder } = await phoneHolding(IPHONE, {
      [`${KEPT}kroma-downloads/index.json`]: 'new',
      [`${IPHONE}kroma-downloads/late.mp4`]: 'film',
    });
    disk.locked = true;

    const folder = privateFolder('kroma-downloads');

    expect(folder).toBe(`${KEPT}kroma-downloads/`);
    expect(disk.files.has(`${IPHONE}kroma-downloads/late.mp4`)).toBe(true);
  });
});

describe('on an Android phone', () => {
  it('lists nothing, and leaves every file where it is', async () => {
    const { listedFolder, privateFolder } = await phoneHolding(ANDROID, {
      [`${ANDROID}kroma/kroma-prefs.json`]: 'theme',
    });

    const folder = privateFolder('kroma');

    expect(listedFolder).toBeNull();
    expect(folder).toBe(`${ANDROID}kroma/`);
    expect(held()).toEqual({ [`${ANDROID}kroma/kroma-prefs.json`]: 'theme' });
  });
});
