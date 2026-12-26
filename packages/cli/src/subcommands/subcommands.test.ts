import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audit } from './audit';
import { build } from './build';
import { cargo } from './cargo';
import { check } from './check';
import { create } from './create';
import { dev } from './dev';
import { install } from './install';
import { login } from './login';
import { publish } from './publish';
import { registry } from './registry';
import { release } from './release';
import { serve } from './serve';
import { stamp } from './stamp';
import { test } from './test';

const handlers = vi.hoisted(() => ({
  create: vi.fn(),
  dev: vi.fn(),
  build: vi.fn(),
  check: vi.fn(),
  test: vi.fn(),
  audit: vi.fn(),
  install: vi.fn(),
  login: vi.fn(),
  cargo: vi.fn(),
  registry: vi.fn(),
  serve: vi.fn(),
  release: vi.fn(),
  publish: vi.fn(),
  stamp: vi.fn(),
}));

vi.mock('../exit-after', () => ({ exitAfter: (work: Promise<number>) => work }));
vi.mock('../commands/create', () => ({ createCommand: handlers.create }));
vi.mock('../commands/dev', () => ({ devCommand: handlers.dev }));
vi.mock('../commands/build', () => ({ buildCommand: handlers.build }));
vi.mock('../commands/check', () => ({ checkCommand: handlers.check }));
vi.mock('../commands/test', () => ({ testCommand: handlers.test }));
vi.mock('../commands/audit', () => ({ auditCommand: handlers.audit }));
vi.mock('../commands/install', () => ({ installCommand: handlers.install }));
vi.mock('../commands/login', () => ({ loginCommand: handlers.login }));
vi.mock('../commands/cargo', () => ({ cargoCommand: handlers.cargo }));
vi.mock('../commands/registry', () => ({ registryCommand: handlers.registry }));
vi.mock('../commands/serve', () => ({ serveCommand: handlers.serve }));
vi.mock('../commands/release', () => ({ releaseCommand: handlers.release }));
vi.mock('../commands/publish', () => ({ publishCommand: handlers.publish }));
vi.mock('../commands/stamp', () => ({ stampCommand: handlers.stamp }));

type Run = (context: { args: Record<string, unknown>; rawArgs: string[] }) => Promise<unknown>;

function runOf(command: { run?: unknown }): Run {
  return command.run as Run;
}

beforeEach(() => {
  for (const handler of Object.values(handlers)) {
    handler.mockReset().mockResolvedValue(0);
  }
});

describe('create', () => {
  it('hands the flags on, leaving unset ones undefined', async () => {
    await runOf(create)({ args: { id: 'tv.acme.notes', 'in-repo': true, yes: true }, rawArgs: [] });

    expect(handlers.create).toHaveBeenCalledWith({
      dir: undefined,
      id: 'tv.acme.notes',
      name: undefined,
      description: undefined,
      kind: undefined,
      example: undefined,
      storage: undefined,
      inRepo: true,
      install: true,
      yes: true,
    });
  });

  it('skips the install when asked', async () => {
    await runOf(create)({ args: { install: false, storage: false }, rawArgs: [] });

    expect(handlers.create).toHaveBeenCalledWith(
      expect.objectContaining({ install: false, storage: false }),
    );
  });
});

describe('dev', () => {
  it('hands the directory and server flags on', async () => {
    await runOf(dev)({
      args: { dir: 'm', server: 's', token: 'k', 'server-bin': 'b', 'server-image': 'i' },
      rawArgs: [],
    });

    expect(handlers.dev).toHaveBeenCalledWith({
      dir: 'm',
      server: 's',
      token: 'k',
      serverBin: 'b',
      serverImage: 'i',
    });
  });
});

describe('build', () => {
  it('picks the release profile by default and the dev one with debug', async () => {
    await runOf(build)({ args: { _: ['a'], out: 'o' }, rawArgs: [] });
    await runOf(build)({ args: { _: [], debug: true }, rawArgs: [] });

    expect(handlers.build.mock.calls).toEqual([
      [{ dirs: ['a'], out: 'o', profile: 'release-kmod' }],
      [{ dirs: [], out: undefined, profile: 'dev' }],
    ]);
  });
});

describe('audit', () => {
  it('hands the directories on, and the JSON flag when it is set', async () => {
    await runOf(audit)({ args: { _: ['a'] }, rawArgs: [] });
    await runOf(audit)({ args: { _: [], json: true }, rawArgs: [] });

    expect(handlers.audit.mock.calls).toEqual([
      [{ dirs: ['a'], json: false }],
      [{ dirs: [], json: true }],
    ]);
  });
});

describe('check', () => {
  it('runs both checks unless one is switched off', async () => {
    await runOf(check)({ args: { _: ['a'] }, rawArgs: [] });
    await runOf(check)({ args: { _: [], rust: false, ts: false }, rawArgs: [] });

    expect(handlers.check.mock.calls).toEqual([
      [{ dirs: ['a'], rust: true, ts: true }],
      [{ dirs: [], rust: false, ts: false }],
    ]);
  });
});

describe('test', () => {
  it('hands every word on, for the command to tell folders from names', async () => {
    await runOf(test)({ args: { _: ['modules/a', 'a_note'] }, rawArgs: [] });

    expect(handlers.test).toHaveBeenCalledWith({ args: ['modules/a', 'a_note'] });
  });
});

describe('install', () => {
  it('hands the id, file and server flags on', async () => {
    await runOf(install)({ args: { id: 'i', file: 'f', from: 'd', server: 's' }, rawArgs: [] });

    expect(handlers.install).toHaveBeenCalledWith({
      id: 'i',
      file: 'f',
      from: 'd',
      server: 's',
      token: undefined,
    });
  });
});

describe('login', () => {
  it('hands the server and credentials on', async () => {
    await runOf(login)({
      args: { server: 's', email: 'e', password: 'p', browser: true },
      rawArgs: [],
    });

    expect(handlers.login).toHaveBeenCalledWith({
      server: 's',
      email: 'e',
      password: 'p',
      browser: true,
    });
  });

  it('keeps the browser closed on --no-browser', async () => {
    await runOf(login)({ args: { browser: false }, rawArgs: [] });

    expect(handlers.login).toHaveBeenCalledWith(expect.objectContaining({ browser: false }));
  });
});

describe('cargo', () => {
  it('drops the double dash from the raw arguments', async () => {
    await runOf(cargo)({ args: {}, rawArgs: ['--', 'test', '-p', 'x'] });

    expect(handlers.cargo).toHaveBeenCalledWith(['test', '-p', 'x']);
  });
});

describe('registry', () => {
  it('hands the source, output, base and signing flag on', async () => {
    await runOf(registry)({ args: { from: 'f', out: 'o', base: 'b' }, rawArgs: [] });
    await runOf(registry)({ args: { sign: true }, rawArgs: [] });

    expect(handlers.registry.mock.calls).toEqual([
      [{ from: 'f', out: 'o', base: 'b', sign: false }],
      [{ from: undefined, out: undefined, base: undefined, sign: true }],
    ]);
  });
});

describe('serve', () => {
  it('turns the port into a number when given', async () => {
    await runOf(serve)({ args: { from: 'f', port: '8080' }, rawArgs: [] });
    await runOf(serve)({ args: {}, rawArgs: [] });

    expect(handlers.serve.mock.calls).toEqual([
      [{ from: 'f', port: 8080 }],
      [{ from: undefined, port: undefined }],
    ]);
  });
});

describe('release', () => {
  it('hands the repo and the dry-run and strict flags on', async () => {
    await runOf(release)({ args: { repo: 'o/n', 'dry-run': true }, rawArgs: [] });

    expect(handlers.release).toHaveBeenCalledWith({
      repo: 'o/n',
      published: undefined,
      from: undefined,
      out: undefined,
      dryRun: true,
      strict: false,
      sign: false,
      signPublished: false,
    });
  });

  it('hands both signing flags on', async () => {
    await runOf(release)({ args: { sign: true, 'sign-published': true }, rawArgs: [] });

    expect(handlers.release).toHaveBeenCalledWith(
      expect.objectContaining({ sign: true, signPublished: true }),
    );
  });
});

describe('publish', () => {
  it('hands the directories, the repository, the branch and the dry-run flag on', async () => {
    await runOf(publish)({
      args: { _: ['m'], repo: 'o/n', branch: 'pages', 'dry-run': true },
      rawArgs: [],
    });

    expect(handlers.publish).toHaveBeenCalledWith({
      dirs: ['m'],
      repo: 'o/n',
      branch: 'pages',
      from: undefined,
      dryRun: true,
    });
  });
});

describe('stamp', () => {
  it('hands the directories and the catalog on and exits 0 once the bundles are built', async () => {
    const code = await runOf(stamp)({
      args: { _: ['modules/tv.acme.notes'], published: 'catalog.json' },
      rawArgs: [],
    });

    expect(code).toBe(0);
    expect(handlers.stamp).toHaveBeenCalledWith({
      dirs: ['modules/tv.acme.notes'],
      published: 'catalog.json',
      out: undefined,
    });
  });
});
