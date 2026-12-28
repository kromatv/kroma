import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { audit } from './audit';
import { build } from './build';
import { cargo } from './cargo';
import { check } from './check';
import { create } from './create';
import { dev } from './dev';
import { i18n } from './i18n';
import { icon } from './icon';
import { init } from './init';
import { install } from './install';
import { login } from './login';
import { point } from './point';
import { publish } from './publish';
import { registry } from './registry';
import { release } from './release';
import { serve } from './serve';
import { stamp } from './stamp';
import { test } from './test';
import { upgrade } from './upgrade';

const handlers = vi.hoisted(() => ({
  audit: vi.fn(),
  build: vi.fn(),
  cargo: vi.fn(),
  check: vi.fn(),
  create: vi.fn(),
  dev: vi.fn(),
  i18n: vi.fn(),
  icon: vi.fn(),
  init: vi.fn(),
  install: vi.fn(),
  login: vi.fn(),
  pointAdd: vi.fn(),
  pointSync: vi.fn(),
  publish: vi.fn(),
  registry: vi.fn(),
  release: vi.fn(),
  serve: vi.fn(),
  stamp: vi.fn(),
  test: vi.fn(),
  upgrade: vi.fn(),
}));

vi.mock('../exit-after', () => ({ exitAfter: (work: Promise<number>) => work }));
vi.mock('../commands/audit', () => ({ auditCommand: handlers.audit }));
vi.mock('../commands/build', () => ({ buildCommand: handlers.build }));
vi.mock('../commands/cargo', () => ({ cargoCommand: handlers.cargo }));
vi.mock('../commands/check', () => ({ checkCommand: handlers.check }));
vi.mock('../commands/create', () => ({ createCommand: handlers.create }));
vi.mock('../commands/dev', () => ({ devCommand: handlers.dev }));
vi.mock('../commands/i18n', () => ({ i18nCommand: handlers.i18n }));
vi.mock('../commands/icon', () => ({ iconCommand: handlers.icon }));
vi.mock('../commands/init', () => ({ initCommand: handlers.init }));
vi.mock('../commands/install', () => ({ installCommand: handlers.install }));
vi.mock('../commands/login', () => ({ loginCommand: handlers.login }));
vi.mock('../commands/publish', () => ({ publishCommand: handlers.publish }));
vi.mock('../commands/registry', () => ({ registryCommand: handlers.registry }));
vi.mock('../commands/release', () => ({ releaseCommand: handlers.release }));
vi.mock('../commands/serve', () => ({ serveCommand: handlers.serve }));
vi.mock('../commands/stamp', () => ({ stampCommand: handlers.stamp }));
vi.mock('../commands/test', () => ({ testCommand: handlers.test }));
vi.mock('../commands/upgrade', () => ({ upgradeCommand: handlers.upgrade }));
vi.mock('../commands/point', () => ({
  pointAdd: handlers.pointAdd,
  pointSync: handlers.pointSync,
}));

const Runs = z.object({
  run: z.custom<(context: object) => unknown>((value) => typeof value === 'function'),
});
const { add, sync } = z.object({ add: Runs, sync: Runs }).parse(point.subCommands);

type Args = Record<string, unknown>;

const run = async (command: { run?: unknown }, args: Args, rawArgs: string[] = []) =>
  Runs.parse(command).run({ args, rawArgs });

const CASES: [string, { run?: unknown }, Args, keyof typeof handlers, Args][] = [
  [
    'init: the folder and the install',
    init,
    { dir: 'mine', install: false },
    'init',
    { dir: 'mine', install: false },
  ],
  [
    'icon: what to draw, its numbers read',
    icon,
    { dir: 'mine', icon: 'bell', ground: 'iris', size: '60', open: false },
    'icon',
    {
      dir: 'mine',
      search: undefined,
      open: false,
      request: { icon: 'bell', ground: 'iris', size: 60 },
    },
  ],
  [
    'create: its flags, leaving unset ones undefined',
    create,
    { id: 'tv.acme.notes', 'in-repo': true, yes: true },
    'create',
    {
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
    },
  ],
  [
    'create: no install when asked',
    create,
    { install: false, storage: false },
    'create',
    expect.objectContaining({ install: false, storage: false }),
  ],
  [
    'dev: the directory and the server flags',
    dev,
    { dir: 'm', server: 's', token: 'k', 'server-bin': 'b', 'server-image': 'i' },
    'dev',
    { dir: 'm', server: 's', token: 'k', serverBin: 'b', serverImage: 'i' },
  ],
  [
    'build: the release profile by default',
    build,
    { _: ['a'], out: 'o' },
    'build',
    { dirs: ['a'], out: 'o', profile: 'release-kmod' },
  ],
  [
    'build: the dev profile with debug',
    build,
    { _: [], debug: true },
    'build',
    { dirs: [], out: undefined, profile: 'dev' },
  ],
  ['audit: the directories', audit, { _: ['a'] }, 'audit', { dirs: ['a'], json: false }],
  ['audit: the JSON flag', audit, { _: [], json: true }, 'audit', { dirs: [], json: true }],
  [
    'check: both checks by default',
    check,
    { _: ['a'] },
    'check',
    { dirs: ['a'], rust: true, ts: true },
  ],
  [
    'check: the ones switched off',
    check,
    { _: [], rust: false, ts: false },
    'check',
    { dirs: [], rust: false, ts: false },
  ],
  [
    'test: every word, for the command to tell folders from names',
    test,
    { _: ['modules/a', 'a_note'], rust: false, component: true },
    'test',
    { args: ['modules/a', 'a_note'], rust: false, component: true },
  ],
  [
    'install: the id, the file and the server flags',
    install,
    { id: 'i', file: 'f', from: 'd', server: 's' },
    'install',
    { id: 'i', file: 'f', from: 'd', server: 's', token: undefined },
  ],
  [
    'login: the server and the credentials',
    login,
    { server: 's', email: 'e', password: 'p', browser: true },
    'login',
    { server: 's', email: 'e', password: 'p', browser: true },
  ],
  [
    'login: a closed browser on --no-browser',
    login,
    { browser: false },
    'login',
    expect.objectContaining({ browser: false }),
  ],
  [
    'registry: the source, the output and the base',
    registry,
    { from: 'f', out: 'o', base: 'b' },
    'registry',
    { from: 'f', out: 'o', base: 'b', sign: false },
  ],
  [
    'registry: the signing flag',
    registry,
    { sign: true },
    'registry',
    { from: undefined, out: undefined, base: undefined, sign: true },
  ],
  [
    'serve: the port as a number',
    serve,
    { from: 'f', port: '8080' },
    'serve',
    { from: 'f', port: 8080 },
  ],
  ['serve: no port when none is given', serve, {}, 'serve', { from: undefined, port: undefined }],
  [
    'release: the repository and the dry-run and strict flags',
    release,
    { repo: 'o/n', 'dry-run': true },
    'release',
    {
      repo: 'o/n',
      published: undefined,
      from: undefined,
      out: undefined,
      dryRun: true,
      strict: false,
    },
  ],
  [
    'release: both signing flags',
    release,
    { repo: 'o/n', sign: true, 'sign-published': true },
    'release',
    { repo: 'o/n', dryRun: false, strict: false, sign: true, signPublished: true },
  ],
  [
    'publish: the directories, the repository, the branch and the dry-run flag',
    publish,
    { _: ['m'], repo: 'o/n', branch: 'pages', 'dry-run': true },
    'publish',
    { dirs: ['m'], repo: 'o/n', branch: 'pages', from: undefined, dryRun: true },
  ],
  [
    'stamp: the directories and the catalog',
    stamp,
    { _: ['modules/tv.acme.notes'], published: 'catalog.json' },
    'stamp',
    { dirs: ['modules/tv.acme.notes'], published: 'catalog.json', out: undefined },
  ],
  [
    'point add: the definer and the source',
    add,
    { definer: 'core', from: 'core.json' },
    'pointAdd',
    { definer: 'core', from: 'core.json' },
  ],
  ['point sync: the major flag', sync, { major: true }, 'pointSync', { major: true }],
  [
    'upgrade: the version to move to and the file for the notes',
    upgrade,
    { to: 'canary', notes: 'pr.md' },
    'upgrade',
    { to: 'canary', notes: 'pr.md' },
  ],
];

beforeEach(() => {
  for (const handler of Object.values(handlers)) {
    handler.mockReset().mockResolvedValue(0);
  }
});

it.each(CASES)('hands on %s', async (...[, command, args, handler, options]) => {
  expect(await run(command, args)).toBe(0);
  expect(handlers[handler]).toHaveBeenCalledWith(options);
});

describe('cargo', () => {
  it('drops the double dash from the raw arguments', async () => {
    await run(cargo, {}, ['--', 'test', '-p', 'x']);

    expect(handlers.cargo).toHaveBeenCalledWith(['test', '-p', 'x'], process.cwd());
  });
});

describe('i18n', () => {
  afterEach(() => {
    process.exitCode = undefined;
  });

  it('exits with the code of the command it hands every word to', async () => {
    handlers.i18n.mockResolvedValue(3);

    await run(i18n, {}, ['check', '--strict']);

    expect(handlers.i18n).toHaveBeenCalledWith({ argv: ['check', '--strict'] });
    expect(process.exitCode).toBe(3);
  });

  it('prints why it failed and exits 1', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    handlers.i18n.mockRejectedValue(new Error('no module here'));

    await run(i18n, {});

    expect(error).toHaveBeenCalledWith('no module here');
    expect(process.exitCode).toBe(1);
  });
});
