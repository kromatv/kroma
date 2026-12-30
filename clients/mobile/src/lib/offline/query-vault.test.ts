import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { QueryVault } = await import('./query-vault');
const { queryLine, writeLines } = await import('./query-lines');
const { disk, fakeFileSystem } = await import('./fake-disk.fixture');

const ANNA = { serverUrl: 'https://kroma.test', userId: 'anna' };
const FOLDER = 'file:///docs/kroma-offline/https_kroma_test-anna/';
const LOG = `${FOLDER}queries.log`;
const OLD = `${FOLDER}queries.json`;
const NOW = Date.now();
const FILMS = { key: ['films'], data: ['m1'], at: NOW };
const SHOWS = { key: ['shows'], data: ['s1'], at: NOW - 1 };

const BUILD = '0.1.41 b2';
const MARK = `${BUILD};`;
const vaultOf = (build: string) => new QueryVault(ANNA, build);

const leftBehind = (queries: unknown) => disk.files.set(OLD, JSON.stringify({ v: 1, queries }));

const logged = () => disk.files.get(LOG) ?? '';

beforeEach(() => {
  disk.files.clear();
});

describe('one account’s kept reads', () => {
  it('reads back what it kept', async () => {
    const vault = vaultOf(BUILD);
    await vault.keep(SHOWS);
    await vault.keep(FILMS);

    expect(await vaultOf(BUILD).read()).toEqual([FILMS, SHOWS]);
  });

  it.each([
    ['this build', MARK],
    ['another', ''],
  ])('passes over an answer %s was closed in the middle of', async (_, mark) => {
    const torn = { ...queryLine(SHOWS), body: '["s' };
    disk.files.set(LOG, mark + writeLines([queryLine(FILMS), torn]));

    expect(await vaultOf(BUILD).read()).toEqual([FILMS]);
  });

  it('answers nothing for an account it kept nothing for', async () => {
    expect(await vaultOf(BUILD).read()).toEqual([]);
  });

  it('adds an answer without writing the others again', async () => {
    const vault = vaultOf(BUILD);
    await vault.keep(FILMS);
    const before = logged();

    await vault.keep(SHOWS);

    expect(fakeFileSystem.writeAsStringAsync).toHaveBeenLastCalledWith(
      LOG,
      logged().slice(before.length),
      { append: true },
    );
    expect(logged()).toBe(`${before}\n["shows"]\t${SHOWS.at}\t["s1"]`);
  });

  it('writes only the time of an answer that came again unchanged', async () => {
    const vault = vaultOf(BUILD);
    await vault.keep(FILMS);
    const before = logged();

    await vault.keep({ ...FILMS, at: NOW + 5 });

    expect(logged()).toBe(`${before}\n["films"]\t${NOW + 5}\t`);
  });

  it('writes nothing for an answer it read back', async () => {
    await vaultOf(BUILD).keep(FILMS);
    const vault = vaultOf(BUILD);
    const [films] = await vault.read();
    const before = logged();

    await vault.keep(films ?? SHOWS);

    expect(logged()).toBe(before);
  });

  it('writes in full an answer that is not an object, and one two reads share', async () => {
    const vault = vaultOf(BUILD);
    await vault.keep({ key: ['next'], data: null, at: 1 });
    await vault.keep({ key: ['next'], data: null, at: 2 });
    await vault.keep(FILMS);
    await vault.keep({ ...FILMS, key: ['saved'] });

    expect(logged()).toBe(
      `\n["next"]\t1\tnull\n["next"]\t2\tnull\n["films"]\t${NOW}\t["m1"]\n["saved"]\t${NOW}\t["m1"]`,
    );
  });

  it('keeps the next answer after a write that failed', async () => {
    const vault = vaultOf(BUILD);
    fakeFileSystem.writeAsStringAsync.mockRejectedValueOnce(new Error('full'));

    await expect(vault.keep(FILMS)).rejects.toThrow('full');
    await vault.keep(SHOWS);

    expect(await vaultOf(BUILD).read()).toEqual([SHOWS]);
  });

  it('drops the answers newer ones replaced when it opens a log mostly made of them', async () => {
    const vault = vaultOf(BUILD);
    await vault.keep({ ...FILMS, data: ['m1'], at: NOW - 3 });
    await vault.keep({ ...FILMS, data: ['m2'], at: NOW - 2 });
    await vault.keep({ ...FILMS, data: ['m3'], at: NOW });

    await vaultOf(BUILD).read();

    expect(logged()).toBe(`${MARK}\n["films"]\t${NOW}\t["m3"]`);
    expect([...disk.files.keys()]).toEqual([LOG]);
  });

  it.each([
    { pad: 155, rewritten: false },
    { pad: 156, rewritten: true },
  ])('writes the log again only past twice what its answers weigh', async ({ pad, rewritten }) => {
    const data = ['x'.repeat(100)];
    const replaced = queryLine({ ...FILMS, data: ['x'.repeat(pad)], at: NOW - 3 });
    const answers = [queryLine({ ...FILMS, data }), queryLine({ ...SHOWS, data })];
    disk.files.set(LOG, MARK + writeLines([replaced, ...answers]));

    await vaultOf(BUILD).read();

    expect(logged() === MARK + writeLines(answers)).toBe(rewritten);
  });

  it('counts eight megabytes from the last time it read the log', async () => {
    const vault = vaultOf(BUILD);
    await vault.read();
    fakeFileSystem.readAsStringAsync.mockClear();
    const line = writeLines([queryLine({ ...FILMS, data: [''] })]).length;
    await vault.keep({ ...FILMS, data: ['x'.repeat(8 * 1024 * 1024 - line)] });
    await vault.trim();
    const early = fakeFileSystem.readAsStringAsync.mock.calls.length;

    await vault.keep(SHOWS);
    await vault.trim();

    expect(early).toBe(0);
    expect(fakeFileSystem.readAsStringAsync).toHaveBeenCalledTimes(1);
  });

  it('trims a log that grew past eight megabytes, and leaves a smaller one', async () => {
    const vault = vaultOf(BUILD);
    const heavy = 'x'.repeat(3 * 1024 * 1024);
    await vault.keep({ ...FILMS, data: [heavy, 1], at: NOW - 3 });
    await vault.keep({ ...FILMS, data: [heavy, 2], at: NOW - 2 });
    await vault.trim();
    const untouched = logged().split('\n').length;

    await vault.keep({ ...FILMS, data: [heavy, 3], at: NOW });
    await vault.trim();

    expect(untouched).toBe(3);
    expect(logged()).toBe(`${MARK}\n["films"]\t${NOW}\t["${heavy}",3]`);
  });
});

describe('a log that another build of the app wrote', () => {
  const section = { id: 'new', title: 'New', layout: 'rail', notes: {}, items: [] };
  const home = {
    key: ['kroma', ANNA.serverUrl, 'media', 'homeCards', { layouts: ['hero'] }],
    data: [section],
    at: NOW,
  };
  const reread = { ...home, data: [{ ...section, arrivals: {} }] };
  const TRACKS = { key: ['chosenTracks', 'm1'], data: { subtitle: 'off' }, at: NOW - 1 };
  const putTogether = { key: ['myListItems', ['m1']], data: [{ type: 'movie' }], at: NOW - 2 };

  it.each([
    ['said so', '0.1.41 b1;'],
    ['said nothing, as 0.1.40', ''],
  ])('is read again as this build reads an answer, when it %s', async (_, mark) => {
    disk.files.set(LOG, mark + writeLines([home, TRACKS, putTogether].map(queryLine)));

    expect(await vaultOf(BUILD).read()).toEqual([reread, TRACKS]);
    expect(logged().startsWith(`${MARK}\n`)).toBe(true);
    expect(logged()).not.toContain('myListItems');
  });

  it('is read again once', async () => {
    disk.files.set(LOG, writeLines([queryLine(home)]));
    await vaultOf(BUILD).read();
    fakeFileSystem.moveAsync.mockClear();

    expect(await vaultOf(BUILD).read()).toEqual([reread]);
    expect(fakeFileSystem.moveAsync).not.toHaveBeenCalled();
  });

  it('is drawn even when the phone has no room to write it again', async () => {
    disk.files.set(LOG, writeLines([queryLine(home)]));
    fakeFileSystem.writeAsStringAsync.mockRejectedValueOnce(new Error('full'));

    expect(await vaultOf(BUILD).read()).toEqual([reread]);
    expect(logged()).toBe(writeLines([queryLine(home)]));
  });

  it('takes what this build answers next', async () => {
    const vault = vaultOf(BUILD);
    await vault.read();
    await vault.keep(FILMS);

    expect(logged()).toBe(`${MARK}\n["films"]\t${NOW}\t["m1"]`);
  });
});

describe('the one file an earlier version kept', () => {
  it('moves its reads to the log once, and deletes it', async () => {
    leftBehind([FILMS, SHOWS]);

    const queries = await vaultOf(BUILD).read();

    expect(queries).toEqual([FILMS, SHOWS]);
    expect([...disk.files.keys()]).toEqual([LOG]);
    expect(await vaultOf(BUILD).read()).toEqual([FILMS, SHOWS]);
  });

  it('deletes it without failing when it is already gone', async () => {
    leftBehind([FILMS]);

    await vaultOf(BUILD).read();

    expect(fakeFileSystem.deleteAsync).toHaveBeenCalledWith(OLD, { idempotent: true });
  });

  it('is not read again once the log is there, even emptied', async () => {
    leftBehind([FILMS]);
    disk.files.set(LOG, '');

    expect(await vaultOf(BUILD).read()).toEqual([]);
  });

  it('leaves out a file of another shape', async () => {
    leftBehind('films');

    expect(await vaultOf(BUILD).read()).toEqual([]);
  });
});
