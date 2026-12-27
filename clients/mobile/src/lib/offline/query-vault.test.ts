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

const leftBehind = (queries: unknown) => disk.files.set(OLD, JSON.stringify({ v: 1, queries }));

const logged = () => disk.files.get(LOG) ?? '';

beforeEach(() => {
  disk.files.clear();
});

describe('one account’s kept reads', () => {
  it('reads back what it kept', async () => {
    const vault = new QueryVault(ANNA);
    await vault.keep(SHOWS);
    await vault.keep(FILMS);

    expect(await new QueryVault(ANNA).read()).toEqual([FILMS, SHOWS]);
  });

  it('passes over an answer the app closed in the middle of', async () => {
    const torn = { ...queryLine(SHOWS), body: '["s' };
    disk.files.set(LOG, writeLines([queryLine(FILMS), torn]));

    expect(await new QueryVault(ANNA).read()).toEqual([FILMS]);
  });

  it('answers nothing for an account it kept nothing for', async () => {
    expect(await new QueryVault(ANNA).read()).toEqual([]);
  });

  it('adds an answer without writing the others again', async () => {
    const vault = new QueryVault(ANNA);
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
    const vault = new QueryVault(ANNA);
    await vault.keep(FILMS);
    const before = logged();

    await vault.keep({ ...FILMS, at: NOW + 5 });

    expect(logged()).toBe(`${before}\n["films"]\t${NOW + 5}\t`);
  });

  it('writes nothing for an answer it read back', async () => {
    await new QueryVault(ANNA).keep(FILMS);
    const vault = new QueryVault(ANNA);
    const [films] = await vault.read();
    const before = logged();

    await vault.keep(films ?? SHOWS);

    expect(logged()).toBe(before);
  });

  it('writes in full an answer that is not an object, and one two reads share', async () => {
    const vault = new QueryVault(ANNA);
    await vault.keep({ key: ['next'], data: null, at: 1 });
    await vault.keep({ key: ['next'], data: null, at: 2 });
    await vault.keep(FILMS);
    await vault.keep({ ...FILMS, key: ['saved'] });

    expect(logged()).toBe(
      `\n["next"]\t1\tnull\n["next"]\t2\tnull\n["films"]\t${NOW}\t["m1"]\n["saved"]\t${NOW}\t["m1"]`,
    );
  });

  it('keeps the next answer after a write that failed', async () => {
    const vault = new QueryVault(ANNA);
    fakeFileSystem.writeAsStringAsync.mockRejectedValueOnce(new Error('full'));

    await expect(vault.keep(FILMS)).rejects.toThrow('full');
    await vault.keep(SHOWS);

    expect(await new QueryVault(ANNA).read()).toEqual([SHOWS]);
  });

  it('drops the answers newer ones replaced when it opens a log mostly made of them', async () => {
    const vault = new QueryVault(ANNA);
    await vault.keep({ ...FILMS, data: ['m1'], at: NOW - 3 });
    await vault.keep({ ...FILMS, data: ['m2'], at: NOW - 2 });
    await vault.keep({ ...FILMS, data: ['m3'], at: NOW });

    await new QueryVault(ANNA).read();

    expect(logged()).toBe(`\n["films"]\t${NOW}\t["m3"]`);
    expect([...disk.files.keys()]).toEqual([LOG]);
  });

  it.each([
    { pad: 165, rewritten: false },
    { pad: 166, rewritten: true },
  ])('writes the log again only past twice what its answers weigh', async ({ pad, rewritten }) => {
    const data = ['x'.repeat(100)];
    const replaced = queryLine({ ...FILMS, data: ['x'.repeat(pad)], at: NOW - 3 });
    const answers = [queryLine({ ...FILMS, data }), queryLine({ ...SHOWS, data })];
    disk.files.set(LOG, writeLines([replaced, ...answers]));

    await new QueryVault(ANNA).read();

    expect(logged() === writeLines(answers)).toBe(rewritten);
  });

  it('counts eight megabytes from the last time it read the log', async () => {
    const vault = new QueryVault(ANNA);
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
    const vault = new QueryVault(ANNA);
    const heavy = 'x'.repeat(3 * 1024 * 1024);
    await vault.keep({ ...FILMS, data: [heavy, 1], at: NOW - 3 });
    await vault.keep({ ...FILMS, data: [heavy, 2], at: NOW - 2 });
    await vault.trim();
    const untouched = logged().split('\n').length;

    await vault.keep({ ...FILMS, data: [heavy, 3], at: NOW });
    await vault.trim();

    expect(untouched).toBe(3);
    expect(logged()).toBe(`\n["films"]\t${NOW}\t["${heavy}",3]`);
  });
});

describe('the one file an earlier version kept', () => {
  it('moves its reads to the log once, and deletes it', async () => {
    leftBehind([FILMS, SHOWS]);

    const queries = await new QueryVault(ANNA).read();

    expect(queries).toEqual([FILMS, SHOWS]);
    expect([...disk.files.keys()]).toEqual([LOG]);
    expect(await new QueryVault(ANNA).read()).toEqual([FILMS, SHOWS]);
  });

  it('deletes it without failing when it is already gone', async () => {
    leftBehind([FILMS]);

    await new QueryVault(ANNA).read();

    expect(fakeFileSystem.deleteAsync).toHaveBeenCalledWith(OLD, { idempotent: true });
  });

  it('is not read again once the log is there, even emptied', async () => {
    leftBehind([FILMS]);
    disk.files.set(LOG, '');

    expect(await new QueryVault(ANNA).read()).toEqual([]);
  });

  it('leaves out a file of another shape', async () => {
    leftBehind('films');

    expect(await new QueryVault(ANNA).read()).toEqual([]);
  });
});
