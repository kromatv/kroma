import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hostCrate } from './host-crate';
import { put } from './module-files.fixture';
import { CLI_ROOT } from './scaffold/versions';

describe('hostCrate', () => {
  it('is the one of the repository the module is in', () => {
    const repo = mkdtempSync(join(tmpdir(), 'kroma-host-crate-'));
    put(join(repo, 'server/Cargo.toml'));
    put(join(repo, 'server/crates/kroma-audit/Cargo.toml'));
    put(join(repo, 'modules/tv.acme.notes/module.json'));

    const manifest = hostCrate('kroma-audit', join(repo, 'modules/tv.acme.notes'));

    expect(manifest).toBe(join(repo, 'server/crates/kroma-audit/Cargo.toml'));
  });

  it('is looked for beside the CLI outside the repository, and named when it is missing', () => {
    const alone = mkdtempSync(join(tmpdir(), 'kroma-host-crate-'));

    expect(() => hostCrate('kroma-audit', alone)).toThrow(
      `no kroma-audit at ${join(CLI_ROOT, 'rust/kroma-audit')}: reinstall @kromatv/sdk`,
    );
  });
});
