import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeChild } from './io.fixture';
import { watchProcess } from './watch-process';

const settle = () => new Promise(setImmediate);

const shown: unknown[] = [];

beforeEach(() => {
  shown.length = 0;
  vi.spyOn(process.stderr, 'write').mockImplementation((text) => shown.push(text) > 0);
});

describe('watchProcess', () => {
  it('writes only the lines asked for, from the moment they are asked for', async () => {
    const child = new FakeChild();
    const watched = watchProcess(child);
    child.stdout.write('module: before\n');
    await settle();

    watched.echo((line) => line.startsWith('module'));
    child.stdout.write('module: one\nserver: two\n');
    await settle();

    expect(shown).toEqual(['module: one\n']);
  });

  it('waits for the end of a line that arrives in two halves', async () => {
    const child = new FakeChild();
    watchProcess(child).echo((line) => line.startsWith('module'));

    child.stdout.write('modu');
    await settle();
    child.stdout.write('le: one\n');
    await settle();

    expect(shown).toEqual(['module: one\n']);
  });

  it('keeps the last lines, the unfinished one too, whatever it writes', async () => {
    const child = new FakeChild();
    const watched = watchProcess(child);

    child.stderr.write(`${Array.from({ length: 40 }, (_, at) => `line ${at}`).join('\n')}\nhalf`);
    await settle();

    expect(watched.tail().split('\n')).toHaveLength(31);
    expect(watched.tail()).toMatch(/^line 10\n(.|\n)*line 39\nhalf$/);
    expect(shown).toEqual([]);
  });
});
