import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ModuleRecord,
  RegistryDescriptor,
  RegistryIndex,
  signedMessage,
  verifySignature,
} from '@kromatv/registry';
import { manifestOf, packLibrary, put } from '../module-files.fixture';
import { readBundles } from '../bundle/read';
import { toTar } from '../bundle/tar';
import { type FakeGitHub, fakeGitHub, seedRelease } from '../publish/github.fixture';
import { createSigner, loadSigner, signingKeyPath } from '../publish/signing';
import { type PublishDeps, publishCommand } from './publish';

let dir: string;
let gh: FakeGitHub;

function pack(id: string, version: string, extra: Record<string, unknown> = {}): void {
  const manifest = manifestOf({ id, version, library: true, ...extra });
  packLibrary(join(dir, 'src', id), manifest, join(dir, 'dist', 'modules'));
}

function deps(token: string | null = 'token'): PublishDeps {
  return {
    build: async () => readBundles(join(dir, 'dist', 'modules')),
    repo: async (given) => given ?? 'acme/kroma-notes',
    token: async () => token ?? undefined,
    connect: () => gh,
    signer: {
      path: keyPath(),
      load: () => loadSigner(keyPath()),
      create: () => createSigner(keyPath()),
    },
  };
}

const publish = () => publishCommand({ dirs: [], cwd: dir }, deps());

const keyPath = () => join(dir, 'signing-key.pem');

function served(path: string): unknown {
  const text = gh.branches.get('gh-pages')?.get(path);
  return text === undefined ? undefined : JSON.parse(text);
}

const kmod = () => readFileSync(join(dir, 'dist', 'modules', 'tv.acme.notes.kmod'));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-publish-'));
  gh = fakeGitHub();
  vi.stubEnv('CI', '');
  vi.stubEnv('KROMA_SIGNING_KEY', '');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

async function publishOn(day: string, version: string): Promise<void> {
  vi.setSystemTime(day);
  pack('tv.acme.notes', version);
  await publishCommand({ dirs: [], cwd: dir }, deps());
}

describe('publishCommand', () => {
  it('releases the bundle on its own tag with its checksum beside it', async () => {
    pack('tv.acme.notes', '0.2.0');

    const code = await publish();

    expect(code).toBe(0);
    expect(gh.releases.get('tv.acme.notes@0.2.0')?.release.assets.map((a) => a.name)).toEqual([
      'tv.acme.notes.kmod',
      'tv.acme.notes.kmod.sha256',
    ]);
    expect(gh.releases.get('tv.acme.notes@0.2.0')?.files.get('tv.acme.notes.kmod')).toEqual(kmod());
  });

  it('serves a registry from gh-pages whose artifact is the released bundle', async () => {
    pack('tv.acme.notes', '0.2.0');

    await publish();

    expect(served('registry.json')).toMatchObject({
      url: 'https://acme.github.io/kroma-notes',
      modules: ['tv.acme.notes'],
    });
    const [entry] = RegistryIndex.parse(served('index.json'));
    expect(entry?.artifacts[0]?.url).toBe(
      'https://github.com/acme/kroma-notes/releases/download/tv.acme.notes@0.2.0/tv.acme.notes.kmod',
    );
    expect(gh.branches.get('gh-pages')?.get('index.html')).toContain(
      '<link rel="kroma-modules" href="registry.json">',
    );
  });

  it('keeps the name the registry already has, escaped on the landing page', async () => {
    pack('tv.acme.notes', '0.2.0');
    const named = {
      apiVersion: 1,
      name: 'Acme <notes> & "co"',
      url: 'https://a.test',
      modules: [],
    };
    gh.branches.set('gh-pages', new Map([['registry.json', JSON.stringify(named)]]));

    await publish();

    expect(gh.branches.get('gh-pages')?.get('index.html')).toContain(
      '<title>Acme &lt;notes&gt; &amp; &quot;co&quot;</title>',
    );
  });

  it('signs the artifact with the key it creates on the first publish', async () => {
    pack('tv.acme.notes', '0.2.0');

    await publish();

    const [entry] = RegistryIndex.parse(served('index.json'));
    const signature = entry?.artifacts[0]?.signature;
    const sha = createHash('sha256').update(kmod()).digest('hex');
    expect(signature?.publicKey).toBe(loadSigner(keyPath())?.publicKey);
    expect(
      signature && (await verifySignature(signature, signedMessage('tv.acme.notes', '0.2.0', sha))),
    ).toBe(true);
    expect(statSync(keyPath()).mode & 0o777).toBe(0o600);
  });

  it('refuses to sign the next version with another key than the published ones', async () => {
    pack('tv.acme.notes', '0.1.0');
    await publish();
    rmSync(keyPath());
    pack('tv.acme.notes', '0.2.0');

    const code = await publish();

    expect(code).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('a server that installed it refuses a version signed by another key'),
    );
    expect(gh.releases.has('tv.acme.notes@0.2.0')).toBe(false);
  });

  it('writes nothing on a dry run, not even a key, and still prints every step', async () => {
    pack('tv.acme.notes', '0.2.0');

    const code = await publishCommand({ dirs: [], cwd: dir, dryRun: true }, deps(null));

    expect(code).toBe(0);
    expect([existsSync(keyPath()), gh.releases.size, gh.commits, gh.site]).toEqual([
      false,
      0,
      [],
      null,
    ]);
    expect(vi.mocked(console.log).mock.calls.flat()).toEqual(
      expect.arrayContaining([
        `  create a signing key at ${keyPath()} and sign every bundle with it`,
        '  release  tv.acme.notes@0.2.0 on github.com/acme/kroma-notes',
        '  pages    serve gh-pages on GitHub Pages',
      ]),
    );
  });

  it('builds the module and plans against GitHub itself when nothing stands in for them', async () => {
    const project = join(dir, 'src', 'tv.acme.notes');
    put(join(project, 'module.json'), manifestOf({ library: true }));
    vi.stubEnv('XDG_CONFIG_HOME', dir);
    vi.stubEnv('GH_TOKEN', 'token');
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    const { publicKey } = createSigner();

    const code = await publishCommand({ dirs: [project], repo: 'acme/x', cwd: dir, dryRun: true });

    const said = vi.mocked(console.log).mock.calls.flat();
    expect(code).toBe(0);
    expect(said).toContain('  release  tv.acme.notes@0.1.0 on github.com/acme/x');
    expect(said).toContain(`  sign every bundle with ${publicKey} (${signingKeyPath()})`);
  });

  it('refuses to publish nothing', async () => {
    mkdirSync(join(dir, 'empty'));

    await expect(publishCommand({ dirs: [], cwd: dir, from: 'empty' }, deps())).rejects.toThrow(
      'no module to publish',
    );
  });

  it.each([
    [
      'the root of the domain for a repository named after its owner',
      'https://acme.github.io',
      false,
    ],
    ['the address of a Pages site that is already on', 'https://modules.acme.org', true],
  ])('serves the registry at %s', async (_, url, on) => {
    pack('tv.acme.notes', '0.2.0');
    gh = fakeGitHub('Acme/acme.github.io');
    const source = { branch: 'gh-pages', path: '/' };
    gh.site = on ? { html_url: `${url}/`, build_type: 'legacy', source } : null;

    await publish();

    expect(served('registry.json')).toMatchObject({ url });
  });

  it('turns GitHub Pages on for the branch and prints the URL to add', async () => {
    pack('tv.acme.notes', '0.2.0');

    await publish();

    expect(gh.site?.source).toEqual({ branch: 'gh-pages', path: '/' });
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('registry: https://acme.github.io/kroma-notes/registry.json'),
    );
  });

  it('refuses a version already released with other content and writes nothing', async () => {
    pack('tv.acme.notes', '0.2.0', { description: 'first' });
    seedRelease(gh, 'tv.acme.notes@0.2.0', [{ name: 'tv.acme.notes.kmod', bytes: kmod() }]);
    pack('tv.acme.notes', '0.2.0', { description: 'second' });

    const code = await publish();

    expect(code).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('tv.acme.notes@0.2.0 is already released with other content'),
    );
    expect(gh.commits).toEqual([]);
  });

  it('uploads nothing again when the same bundle was already released', async () => {
    pack('tv.acme.notes', '0.2.0');
    seedRelease(gh, 'tv.acme.notes@0.2.0', [{ name: 'tv.acme.notes.kmod', bytes: kmod() }]);

    const code = await publish();

    expect(code).toBe(0);
    expect(gh.releases.get('tv.acme.notes@0.2.0')?.release.assets).toHaveLength(1);
    expect(gh.commits).toHaveLength(1);
  });

  it('serves the released copy when it holds the same content in other bytes', async () => {
    pack('tv.acme.notes', '0.2.0');
    const released = toTar(new Uint8Array(kmod()));
    seedRelease(gh, 'tv.acme.notes@0.2.0', [{ name: 'tv.acme.notes.kmod', bytes: released }]);

    await publish();

    const [entry] = RegistryIndex.parse(served('index.json'));
    expect(entry?.artifacts[0]?.size).toBe(released.length);
    expect(gh.releases.get('tv.acme.notes@0.2.0')?.release.assets).toHaveLength(1);
  });

  it('uploads only what a release already cut lacks', async () => {
    pack('tv.acme.notes', '0.2.0');
    const checksum = { name: 'tv.acme.notes.kmod.sha256', bytes: new Uint8Array() };
    seedRelease(gh, 'tv.acme.notes@0.2.0', [checksum]);

    await publish();

    expect(gh.releases.get('tv.acme.notes@0.2.0')?.release.assets.map((a) => a.name)).toEqual([
      'tv.acme.notes.kmod.sha256',
      'tv.acme.notes.kmod',
    ]);
  });

  it('names the release that went away before the upload', async () => {
    pack('tv.acme.notes', '0.2.0');
    const release = seedRelease(gh, 'tv.acme.notes@0.2.0', []);
    vi.spyOn(gh, 'release').mockResolvedValueOnce(release).mockResolvedValueOnce(null);

    await expect(publish()).rejects.toThrow('no release tv.acme.notes@0.2.0 to upload to');
  });

  it('keeps the versions published before when it publishes the next one', async () => {
    pack('tv.acme.notes', '0.1.0');
    await publish();
    pack('tv.acme.notes', '0.2.0');

    await publish();

    const record = ModuleRecord.parse(served('m/tv.acme.notes.json'));
    expect(record.latest).toBe('0.2.0');
    expect(Object.keys(record.versions)).toEqual(['0.1.0', '0.2.0']);
  });

  it('dates each version once, the day it is published', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });

    await publishOn('2026-12-01T09:00:00.000Z', '0.1.0');
    await publishOn('2026-12-20T09:00:00.000Z', '0.2.0');

    const { versions } = ModuleRecord.parse(served('m/tv.acme.notes.json'));
    expect(versions).toMatchObject({
      '0.1.0': { releasedAt: '2026-12-01T09:00:00.000Z' },
      '0.2.0': { releasedAt: '2026-12-20T09:00:00.000Z' },
    });
  });

  it('keeps the modules of the registry it did not build this time', async () => {
    pack('tv.acme.other', '1.0.0');
    await publish();
    rmSync(join(dir, 'dist'), { recursive: true });
    pack('tv.acme.notes', '0.2.0');

    await publish();

    expect(RegistryDescriptor.parse(served('registry.json')).modules).toEqual([
      'tv.acme.notes',
      'tv.acme.other',
    ]);
  });

  it('refuses a version older than the one the registry serves', async () => {
    pack('tv.acme.notes', '0.2.0');
    await publish();
    pack('tv.acme.notes', '0.1.0');

    const code = await publish();

    expect(code).toBe(1);
    expect(gh.releases.has('tv.acme.notes@0.1.0')).toBe(false);
  });

  it.each([
    ['main/docs', { build_type: 'legacy', source: { branch: 'main', path: '/docs' } }],
    ['a workflow', { build_type: 'workflow' }],
  ])('refuses a repository whose Pages site is built from %s', async (from, site) => {
    pack('tv.acme.notes', '0.2.0');
    gh.site = { html_url: 'https://acme.github.io/kroma-notes/', ...site };

    await expect(publish()).rejects.toThrow(`is built from ${from}`);
    expect(gh.releases.size).toBe(0);
  });

  it('needs a GitHub token to write', async () => {
    pack('tv.acme.notes', '0.2.0');

    await expect(publishCommand({ dirs: [], cwd: dir }, deps(null))).rejects.toThrow(
      'needs a GitHub token',
    );
  });

  it('publishes the bundles already packed in --from without building', async () => {
    pack('tv.acme.notes', '0.2.0');
    const build = vi.fn();

    await publishCommand({ dirs: [], cwd: dir, from: 'dist/modules' }, { ...deps(), build });

    expect(build).not.toHaveBeenCalled();
    expect(gh.releases.has('tv.acme.notes@0.2.0')).toBe(true);
  });
});
