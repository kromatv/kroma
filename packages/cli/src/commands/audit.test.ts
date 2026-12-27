import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MODULE_SCHEMA_VERSION } from '@kromatv/registry';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ran = vi.hoisted(() => ({
  exec: vi.fn(),
  build: vi.fn(),
  sdk: '',
}));

vi.mock('../exec', () => ({ exec: ran.exec }));
vi.mock('../scaffold/versions', async (actual) => ({
  ...(await actual<typeof import('../scaffold/versions')>()),
  get CLI_ROOT() {
    return ran.sdk;
  },
}));
vi.mock('../cargo', () => ({
  buildComponent: ran.build,
  targetDir: (cwd: string) => join(cwd, 'target', 'kmod'),
}));

import { HOST_PROFILE } from '../host-crate';
import { put } from '../module-files.fixture';
import { auditCommand, auditHost } from './audit';

function repository(ids: readonly string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-audit-'));
  mkdirSync(join(root, 'server', 'crates', 'kroma-module-audit'), { recursive: true });
  mkdirSync(join(root, 'modules'), { recursive: true });
  writeFileSync(join(root, 'server', 'Cargo.toml'), '[package]\nversion = "0.1.39"\n');
  writeFileSync(join(root, 'server', 'crates', 'kroma-module-audit', 'Cargo.toml'), '');
  for (const id of ids) {
    const dir = join(root, 'modules', id);
    const manifest = { schemaVersion: MODULE_SCHEMA_VERSION, id, name: id, version: '0.1.0' };
    put(join(dir, 'module.json'), manifest);
  }
  return root;
}

beforeEach(() => {
  ran.exec.mockReset().mockResolvedValue({ exitCode: 0, stdout: '', stderr: '' });
  ran.build
    .mockReset()
    .mockImplementation(async (project: { dir: string }) => join(project.dir, 'module.wasm'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('auditHost', () => {
  it('is the repository crate, built where the server workspace builds', () => {
    const root = repository([]);

    const host = auditHost(root, join(root, 'target', 'kmod'));

    expect(host).toEqual({
      manifest: join(root, 'server', 'crates', 'kroma-module-audit', 'Cargo.toml'),
      profile: [],
      env: {},
    });
  });

  it('is the crate the SDK carries outside of it, built beside the module', () => {
    ran.sdk = mkdtempSync(join(tmpdir(), 'kroma-sdk-'));
    const manifest = join(ran.sdk, 'rust', 'kroma-module-audit', 'Cargo.toml');

    expect(() => auditHost(ran.sdk, '/target')).toThrow('reinstall @kromatv/sdk');
    put(manifest);

    expect(auditHost(ran.sdk, '/target')).toEqual({
      manifest,
      profile: HOST_PROFILE,
      env: { CARGO_TARGET_DIR: join('/target', 'hosts') },
    });
  });
});

describe('auditCommand', () => {
  it('runs the audit host on each module with its directory and its component', async () => {
    const root = repository(['tv.acme.a', 'tv.acme.b']);

    const code = await auditCommand({ dirs: [], cwd: root });

    const asked = ran.exec.mock.calls.map(([command, args]) => [command, args.slice(-2)]);
    expect(code).toBe(0);
    expect(asked).toEqual([
      [
        'cargo',
        [join(root, 'modules', 'tv.acme.a'), join(root, 'modules', 'tv.acme.a', 'module.wasm')],
      ],
      [
        'cargo',
        [join(root, 'modules', 'tv.acme.b'), join(root, 'modules', 'tv.acme.b', 'module.wasm')],
      ],
    ]);
  });

  it('optimises the host the SDK carries', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'kroma-audit-own-'));
    ran.sdk = mkdtempSync(join(tmpdir(), 'kroma-sdk-'));
    const manifest = join(ran.sdk, 'rust', 'kroma-module-audit', 'Cargo.toml');
    const id = 'tv.acme.a';
    put(manifest);
    put(join(cwd, 'module.json'), {
      schemaVersion: MODULE_SCHEMA_VERSION,
      id,
      name: id,
      version: '0.1.0',
    });

    const code = await auditCommand({ dirs: [], cwd });

    const [, args, { env }] = ran.exec.mock.calls[0] ?? [];
    expect(code).toBe(0);
    expect(args.slice(0, 4)).toEqual(['run', '--quiet', '--profile', 'module-host']);
    expect(args).toContain('profile.module-host.inherits="release"');
    expect(env.CARGO_TARGET_DIR).toBe(join(cwd, 'target', 'kmod', 'hosts'));
  });

  it('audits every module and then fails when one attempted something undeclared', async () => {
    const root = repository(['tv.acme.a', 'tv.acme.b']);
    ran.exec.mockResolvedValueOnce({ exitCode: 1, stdout: '', stderr: '' });

    const code = await auditCommand({ dirs: [], cwd: root });

    expect(code).toBe(1);
    expect(ran.exec).toHaveBeenCalledTimes(2);
  });

  it('passes a module with no component without running anything for it', async () => {
    const root = repository(['tv.acme.lib']);
    ran.build.mockResolvedValue(null);

    const codes = [
      await auditCommand({ dirs: [], cwd: root }),
      await auditCommand({ dirs: [], cwd: root, json: true }),
    ];

    expect(codes).toEqual([0, 0]);
    expect(ran.exec).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledTimes(1);
  });

  it('asks for JSON when told to', async () => {
    const root = repository(['tv.acme.a']);

    await auditCommand({ dirs: [], cwd: root, json: true });

    expect(ran.exec.mock.calls[0]?.[1].at(-1)).toBe('--json');
  });
});
