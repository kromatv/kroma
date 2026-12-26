import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { confirm, intro, isCancel, log, note, outro, select, text } from '@clack/prompts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exec } from '../exec';
import { put } from '../module-files.fixture';
import { type CreateOptions, createCommand } from './create';

const spinning = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }));
vi.mock('@clack/prompts', () => ({
  confirm: vi.fn(),
  intro: vi.fn(),
  isCancel: vi.fn(),
  log: { success: vi.fn() },
  note: vi.fn(),
  outro: vi.fn(),
  select: vi.fn(),
  spinner: () => spinning,
  text: vi.fn(),
}));
vi.mock('../exec', () => ({ exec: vi.fn() }));

let cwd = '';

const create = (options: CreateOptions = {}) => createCommand({ install: false, cwd, ...options });

function manifest(id: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(cwd, id, 'module.json'), 'utf8'));
}

const asked = () =>
  [...vi.mocked(text).mock.calls, ...vi.mocked(select).mock.calls, ...vi.mocked(confirm).mock.calls]
    .map(([question]) => question.message)
    .sort();

beforeEach(() => {
  vi.resetAllMocks();
  cwd = mkdtempSync(join(tmpdir(), 'kroma-create-prompts-'));
  vi.mocked(isCancel).mockReturnValue(false);
  vi.mocked(text).mockImplementation(async ({ message }) =>
    message === 'Module id' ? 'tv.acme.notes' : `the ${message}`,
  );
  vi.mocked(select).mockResolvedValue('server');
  vi.mocked(confirm).mockResolvedValue(true);
  vi.mocked(exec).mockResolvedValue({ exitCode: 0, stdout: '', stderr: '' });
});

describe('createCommand in a terminal', () => {
  it('asks everything it was not told, and writes the module the answers describe', async () => {
    const code = await create();

    expect(code).toBe(0);
    expect(intro).toHaveBeenCalled();
    expect(asked()).toEqual([
      'Display name',
      'Does the component keep its own database?',
      'Module id',
      'One line about it',
      'What is it?',
    ]);
    expect(manifest('tv.acme.notes')).toMatchObject({
      id: 'tv.acme.notes',
      name: 'the Display name',
      description: 'the One line about it',
      storage: expect.anything(),
    });
  });

  it('asks nothing its flags answered', async () => {
    await create({
      id: 'tv.acme.todo',
      name: 'Todo',
      description: '',
      kind: 'server',
      storage: false,
    });

    expect(asked()).toEqual([]);
    expect(manifest('tv.acme.todo')).toMatchObject({ name: 'Todo', description: '' });
    expect(manifest('tv.acme.todo').storage).toBeUndefined();
  });

  it('takes the folder it was given for the id when it is one', async () => {
    await create({ dir: 'tv.acme.shelf' });

    expect(asked()).not.toContain('Module id');
    expect(vi.mocked(text).mock.calls[0]?.[0].initialValue).toBe('Shelf');
    expect(manifest('tv.acme.shelf').id).toBe('tv.acme.shelf');
  });

  it('asks the id again, starting from the one it was given, when that one is not reverse-DNS', async () => {
    await create({ id: 'Notes' });

    const question = vi.mocked(text).mock.calls[0]?.[0];
    const validate = question?.validate;
    const refusal = (value?: string) =>
      typeof validate === 'function' ? validate(value) : 'no check at all';
    expect(question).toMatchObject({ message: 'Module id', initialValue: 'Notes' });
    expect(refusal('Notes')).toContain('reverse-DNS');
    expect(refusal()).toContain('reverse-DNS');
    expect(refusal('tv.acme.notes')).toBeUndefined();
  });

  it('never asks a page alone about a database, whatever the flag says', async () => {
    vi.mocked(select).mockResolvedValue('ui');

    await create({ id: 'tv.acme.notes', storage: true });

    expect(confirm).not.toHaveBeenCalled();
    expect(manifest('tv.acme.notes').storage).toBeUndefined();
  });

  it('asks the kind when the flag names none it knows', async () => {
    await create({ id: 'tv.acme.notes', kind: 'plugin' });

    expect(asked()).toContain('What is it?');
  });

  it('writes nothing once a question was cancelled', async () => {
    vi.mocked(isCancel).mockReturnValue(true);

    await expect(create()).rejects.toThrow('cancelled');
    expect(() => manifest('tv.acme.notes')).toThrow('ENOENT');
  });

  it('says where the module is and what to run next', async () => {
    await create({ id: 'tv.acme.notes', dir: './here/notes' });

    expect(log.success).toHaveBeenCalledWith('tv.acme.notes in here/notes');
    expect(note).toHaveBeenCalledWith(expect.stringContaining('cd here/notes\n'), 'next');
    expect(outro).toHaveBeenCalledWith('done');
  });
});

describe('createCommand from an example, in a terminal', () => {
  it('asks only the id, starting from the example’s', async () => {
    await create({ example: 'tonight' });

    expect(asked()).toEqual(['Module id']);
    expect(vi.mocked(text).mock.calls[0]?.[0].initialValue).toBe('tv.acme.tonight');
    expect(manifest('tv.acme.notes').name).toBe('Tonight');
  });
});

describe('createCommand, the install', () => {
  it('runs bun install in the new project and shows it', async () => {
    const code = await create({ id: 'tv.acme.notes', kind: 'ui', install: true });

    expect(code).toBe(0);
    expect(exec).toHaveBeenCalledWith('bun', ['install'], {
      cwd: join(cwd, 'tv.acme.notes'),
      quiet: true,
    });
    expect(spinning.stop).toHaveBeenCalledWith('installed');
  });

  it('installs from the root of a checkout, where the workspace links are', async () => {
    put(join(cwd, 'server', 'Cargo.toml'));
    put(join(cwd, 'modules', 'README.md'));

    await create({ id: 'tv.acme.notes', kind: 'ui', install: true });

    expect(spinning.start).toHaveBeenCalledWith('bun install (workspace links)');
    expect(exec).toHaveBeenCalledWith('bun', ['install'], { cwd, quiet: true });
  });

  it('answers 1 and quotes what bun said when the install failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(exec).mockResolvedValue({ exitCode: 1, stdout: '', stderr: 'no network' });

    const code = await create({ id: 'tv.acme.notes', kind: 'ui', install: true });

    expect(code).toBe(1);
    expect(spinning.stop).toHaveBeenCalledWith('bun install failed');
    expect(console.error).toHaveBeenCalledWith('no network');
    expect(note).not.toHaveBeenCalled();
  });

  it('installs the package a component alone takes its crates from', async () => {
    await create({ id: 'tv.acme.notes', kind: 'server', install: true });

    expect(exec).toHaveBeenCalledWith('bun', ['install'], expect.anything());
  });

  it('writes the module all the same on a machine with no git', async () => {
    vi.mocked(exec).mockRejectedValue(new Error('spawn git ENOENT'));

    const code = await create({ id: 'tv.acme.notes', kind: 'server' });

    expect(code).toBe(0);
    expect(manifest('tv.acme.notes').id).toBe('tv.acme.notes');
  });

  it('shows no spinner when it was told not to ask', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await create({ id: 'tv.acme.notes', yes: true, install: true });

    expect(spinning.start).not.toHaveBeenCalled();
    expect(exec).toHaveBeenCalled();
  });
});
