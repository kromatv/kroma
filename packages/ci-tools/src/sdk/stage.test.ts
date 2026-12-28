import { existsSync, rmSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShellCall } from '../shell.fixture';
import { changelog } from './changelog';
import { declareDomains } from './client-domains';
import { inlineIconNames } from './icon-names';
import { BUILT_IN } from './manifest';
import { shipMessageKeys } from './message-keys';
import { stage } from './stage';
import { vendorRust } from './vendor-rust';

const { shell, repo } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('../root', () => ({ root: repo.path }));
vi.mock('./changelog', () => ({ changelog: vi.fn(async () => '# Changelog') }));
vi.mock('./client-domains', () => ({ declareDomains: vi.fn() }));
vi.mock('./icon-names', () => ({ inlineIconNames: vi.fn() }));
vi.mock('./message-keys', () => ({ shipMessageKeys: vi.fn() }));
vi.mock('./vendor-rust', () => ({ vendorRust: vi.fn() }));
vi.mock('./react-native-types', () => ({
  stageReactNativeTypes: vi.fn(),
  REACT_NATIVE_PATHS: {},
}));

const OUT = repo.at('dist/sdk');
const STAGED = `${OUT}/stage/sdk`;

const SCHEMA = 'schema/catalog.schema.json';

const packed = new Map<string, string>();

function packs({ command, cwd }: ShellCall, tarball = 'kromatv-sdk-1.2.3.tgz') {
  if (!command.startsWith('bun pm pack')) {
    return {};
  }
  for (const file of [
    'package.json',
    'tsconfig.module.json',
    'README.md',
    'CHANGELOG.md',
    'table_versions.json',
    SCHEMA,
  ]) {
    const at = `${cwd}/${file}`;
    packed.set(file, existsSync(at) ? repo.read(at.slice(repo.path.length)) : 'absent');
  }
  repo.write({ 'dist/sdk/kromatv-sdk-1.2.3.tgz': 'bytes' });
  return { stdout: `notice\n/elsewhere/${tarball}\n` };
}

beforeEach(() => {
  const manifests = BUILT_IN.map(([dir, name]) => [
    `packages/${dir}/package.json`,
    JSON.stringify({ name, version: '0.0.0', exports: { '.': './src/index.ts' } }),
  ]);
  repo.write({
    ...Object.fromEntries(manifests),
    'packages/cli/package.json': JSON.stringify({
      name: '@kromatv/cli',
      version: '0.0.0',
      dependencies: { vite: '^8.0.0' },
      peerDependencies: {
        react: '>=19',
        'react-dom': '>=19',
        '@testing-library/react': '>=16',
        vitest: '>=5',
      },
    }),
    'packages/cli/tsconfig.module.json': '{"compilerOptions":{"strict":true}}',
    'packages/cli/templates/page.tsx': '',
    'packages/cli/examples/tonight/module.json': '{}',
    'packages/cli/README.md': '# kroma',
    'packages/i18n/schema/catalog.schema.json': '{"$id":"catalog"}',
    'server/crates/kroma-db/src/schema/table_versions.json': '{"items":1}',
    'server/crates/kroma/points/core.json': '{}',
    'modules/README.md': '',
    'dist/sdk/old.tgz': 'old',
  });
  shell.reply = packs;
});

afterEach(() => {
  packed.clear();
  shell.reset();
  repo.empty();
});

describe('stage', () => {
  it('packs one tarball and leaves nothing else of an earlier run or of its own', async () => {
    const path = await stage({ version: '1.2.3', out: OUT });

    expect(path).toBe(`${OUT}/kromatv-sdk-1.2.3.tgz`);
    expect(existsSync(`${OUT}/old.tgz`)).toBe(false);
    expect(existsSync(`${OUT}/stage`)).toBe(false);
  });

  it('emits the declarations of every built-in package, then builds the CLI, the test host and the icon studio', async () => {
    await stage({ version: '1.2.3', out: OUT });

    const emitted = BUILT_IN.map(([dir]) => {
      const from = repo.at(`packages/${dir}`);
      return [from, `bun x tsc --project ${from}/tsconfig.stage.json`];
    });
    expect(shell.calls.map((call) => [call.cwd, call.command])).toEqual([
      ...emitted,
      [
        repo.at('packages/cli'),
        `bun build src/cli.ts --target bun --outdir ${STAGED}/dist --external vite`,
      ],
      [
        repo.at('packages/module-sdk'),
        `bun x vite build --config vite.testing.config.ts --outDir ${STAGED}/testing --emptyOutDir`,
      ],
      [
        repo.at('packages/icon-studio'),
        `bun x vite build --config vite.config.ts --outDir ${STAGED}/studio --emptyOutDir`,
      ],
      [STAGED, `bun pm pack --destination ${OUT} --quiet`],
    ]);
    expect(existsSync(repo.at('packages/ui/tsconfig.stage.json'))).toBe(false);
  });

  it('keeps tests and stories out of the declarations it emits', async () => {
    const configs: unknown[] = [];
    shell.reply = (call) => {
      if (call.command.startsWith('bun x tsc')) {
        const file = `${call.cwd}/tsconfig.stage.json`;
        configs.push(JSON.parse(repo.read(file.slice(repo.path.length))));
      }
      return packs(call);
    };

    await stage({ version: '1.2.3', out: OUT });

    expect(configs[0]).toEqual({
      extends: './tsconfig.json',
      compilerOptions: {
        noEmit: false,
        declaration: true,
        emitDeclarationOnly: true,
        incremental: false,
        rootDir: '.',
        outDir: `${STAGED}/types/registry`,
      },
      include: ['src'],
      exclude: expect.arrayContaining(['src/**/*.test.*', 'src/**/*.story.*']),
    });
  });

  it('stages on a machine that never did, with no README to carry', async () => {
    rmSync(OUT, { recursive: true });
    rmSync(repo.at('packages/cli/README.md'));

    const path = await stage({ version: '1.2.3', out: OUT });

    expect(existsSync(path)).toBe(true);
    expect(packed.get('README.md')).toBe('absent');
  });

  it('finishes the kit with its icon names, the core with its message keys and the client with its domains', async () => {
    await stage({ version: '1.2.3', out: OUT });

    expect(vi.mocked(inlineIconNames).mock.calls).toEqual([
      [repo.at('packages/ui'), `${STAGED}/types/ui`],
    ]);
    expect(vi.mocked(shipMessageKeys).mock.calls).toEqual([
      [repo.at('packages/core'), `${STAGED}/types/core`],
    ]);
    expect(vi.mocked(declareDomains).mock.calls).toEqual([
      [repo.at('packages/client'), `${STAGED}/types/client`],
    ]);
    expect(vendorRust).toHaveBeenCalledWith({
      serverDir: repo.at('server'),
      outDir: `${STAGED}/rust`,
      version: '1.2.3',
    });
  });

  it('writes one manifest, the tsconfig preset and the files around them', async () => {
    await stage({ version: '1.2.3', out: OUT });

    expect(JSON.parse(packed.get('package.json') ?? '')).toMatchObject({
      name: '@kromatv/sdk',
      version: '1.2.3',
      dependencies: { vite: '^8.0.0' },
    });
    expect(JSON.parse(packed.get('tsconfig.module.json') ?? '')).toMatchObject({
      compilerOptions: {
        strict: true,
        paths: { '@kromatv/ui': ['./types/ui/src/index.d.ts'] },
      },
    });
    expect(packed.get('README.md')).toBe('# kroma');
    expect(packed.get(SCHEMA)).toBe('{"$id":"catalog"}');
    expect(packed.get('table_versions.json')).toBe('{"items":1}');
    expect(packed.get('CHANGELOG.md')).toBe('# Changelog');
    expect(changelog).toHaveBeenCalledWith(repo.path, '1.2.3');
  });

  it('fails with what the compiler said, and takes its tsconfig back', async () => {
    shell.reply = () => ({ exitCode: 1, stdout: 'TS2322 ', stderr: 'here' });

    await expect(stage({ version: '1.2.3', out: OUT })).rejects.toThrow(
      'packages/registry: declaration emit failed:\nTS2322 here',
    );
    expect(existsSync(repo.at('packages/registry/tsconfig.stage.json'))).toBe(false);
  });

  it('fails with what the bundler said', async () => {
    shell.reply = (call) =>
      call.command.startsWith('bun build') ? { exitCode: 1, stderr: 'no entry' } : packs(call);

    await expect(stage({ version: '1.2.3', out: OUT })).rejects.toThrow(
      'packages/cli: bundling the CLI failed:\nno entry',
    );
  });

  it('fails with what kept the test host from building', async () => {
    shell.reply = (call) =>
      call.command.startsWith('bun x vite') ? { exitCode: 1, stderr: 'moved' } : packs(call);

    await expect(stage({ version: '1.2.3', out: OUT })).rejects.toThrow(
      'packages/module-sdk: building the test host failed:\nmoved',
    );
  });

  it('fails with what kept the icon studio from building', async () => {
    shell.reply = (call) =>
      call.cwd?.endsWith('icon-studio') ? { exitCode: 1, stderr: 'no page' } : packs(call);

    await expect(stage({ version: '1.2.3', out: OUT })).rejects.toThrow(
      'packages/icon-studio: building the icon studio failed:\nno page',
    );
  });

  it('fails when the pack left no tarball where it was sent', async () => {
    shell.reply = (call) => packs(call, 'other.tgz');

    await expect(stage({ version: '1.2.3', out: OUT })).rejects.toThrow(
      `bun pm pack produced no tarball at ${OUT}/other.tgz`,
    );
  });
});
