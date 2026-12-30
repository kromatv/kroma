import { afterEach, describe, expect, it, vi } from 'vitest';
import { main } from './cache';

const { shell } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));

const prune = () => main(['prune', '--prefix', 'dd-']);
const listed = JSON.stringify([
  { id: 1, key: 'dd-a', createdAt: '2026-08-01T00:00:00Z' },
  { id: 2, key: 'dd-b', createdAt: '2026-08-10T00:00:00Z' },
]);

const printed = () => {
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  return () => log.mock.calls.map(([line]) => String(line)).join('\n');
};

describe('ci cache prune', () => {
  afterEach(() => shell.reset());

  it('deletes every entry but the newest', async () => {
    const output = printed();
    shell.reply = ({ command }) => (command.includes('list') ? { stdout: listed } : {});

    await prune();

    expect(shell.commands().slice(1)).toEqual(['gh cache delete 1']);
    expect(output()).toContain('1 entry retired');
  });

  it('warns and lets the job go on when GitHub refuses', async () => {
    const output = printed();
    shell.reply = () => ({ exitCode: 1, stderr: 'HTTP 503' });

    await prune();

    expect(output()).toMatch(/^::warning::old dd-\* caches were not retired: .+/);
  });

  it('still fails when it is called the wrong way', async () => {
    await expect(main(['prune'])).rejects.toThrow('usage:');
  });
});
