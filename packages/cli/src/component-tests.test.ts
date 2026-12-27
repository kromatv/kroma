import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./cargo', async (importActual) => ({
  ...(await importActual<typeof import('./cargo')>()),
  cargo: vi.fn(),
}));

import { cargo } from './cargo';
import { componentTestArgs } from './component-tests';
import { put } from './module-files.fixture';

const CRATE = 'server/crates/kroma-wasm-test-runner';

let repo = '';

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'kroma-component-tests-'));
  put(join(repo, 'server/Cargo.toml'), '[package]\nversion = "0.1.41"\n');
  put(join(repo, CRATE, 'Cargo.toml'));
  put(join(repo, 'modules/README.md'));
  vi.mocked(cargo).mockReset().mockResolvedValue(0);
});

describe('componentTestArgs', () => {
  it('builds the runner beside the output of the modules, and has cargo use it', async () => {
    const args = await componentTestArgs(repo, '/out');

    expect(args).toEqual([
      '--target',
      'wasm32-wasip2',
      '--config',
      'target.wasm32-wasip2.runner=["/out/test-runner/wasm-test-runner/kroma-wasm-test-runner"]',
    ]);
    const [crate, build, dir] = vi.mocked(cargo).mock.calls[0] ?? [];
    expect(crate).toBe(join(repo, CRATE));
    expect(build?.join(' ')).toBe(
      'build --profile wasm-test-runner --config profile.wasm-test-runner.inherits="release" --config profile.wasm-test-runner.lto=false --config profile.wasm-test-runner.codegen-units=16',
    );
    expect(dir).toBe('/out/test-runner');
  });

  it('stops when the runner does not build', async () => {
    vi.mocked(cargo).mockResolvedValue(101);

    await expect(componentTestArgs(repo, '/out')).rejects.toThrow('did not build');
  });
});
