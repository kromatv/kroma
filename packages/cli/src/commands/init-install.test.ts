import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exec } from '../exec';
import { createCommand } from './create';
import { initCommand } from './init';

vi.mock('../exec', () => ({ exec: vi.fn() }));

let cwd: string;

const printed = () => vi.mocked(console.log).mock.calls.flat().join('\n');

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'kroma-init-install-'));
  vi.mocked(exec).mockReset().mockResolvedValue({ exitCode: 0, stdout: '', stderr: '' });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('initCommand, the install', () => {
  it('installs the SDK the modules will share', async () => {
    const code = await initCommand({ cwd });

    expect(code).toBe(0);
    expect(exec).toHaveBeenCalledWith('bun', ['install'], { cwd, quiet: true });
    expect(printed()).toMatch(
      /^started a repository of modules in \. \(7 files\)\nbun run kroma create /,
    );
  });

  it('answers 1 and quotes what bun said when the install failed', async () => {
    vi.mocked(exec).mockResolvedValue({ exitCode: 1, stdout: '', stderr: 'no network' });

    const code = await initCommand({ cwd });

    expect(code).toBe(1);
    expect(console.error).toHaveBeenCalledWith('no network');
    expect(printed()).not.toContain('bun run kroma create');
  });

  it('installs nothing when it was told not to', async () => {
    const code = await initCommand({ cwd, install: false });

    expect(code).toBe(0);
    expect(exec).not.toHaveBeenCalledWith('bun', expect.anything(), expect.anything());
  });

  it('installs at the root for a component added on a fresh clone, whose crates are there', async () => {
    await initCommand({ cwd, install: false });

    await createCommand({ cwd, id: 'tv.acme.notes', kind: 'server', yes: true });

    expect(exec).toHaveBeenCalledWith('bun', ['install'], { cwd, quiet: true });
  });
});
