import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ModuleRecord,
  RegistryDescriptor,
  RegistryIndex,
  signedMessage,
  verifySignature,
} from '@kromatv/registry';
import { packBundle } from '../bundle/pack';
import { readBundles } from '../bundle/read';
import { type FakeGitHub, fakeGitHub, seedRelease } from '../publish/github.fixture';
import { createSigner, loadSigner } from '../publish/signing';
import { type PublishDeps, publishCommand } from './publish';

let dir: string;
let gh: FakeGitHub;

function pack(id: string, version: string, extra: Record<string, unknown> = {}): void {
  const project = join(dir, 'src', id);
  mkdirSync(project, { recursive: true });
  const manifest = { schemaVersion: 3, id, name: 'Notes', version, library: true, ...extra };
  writeFileSync(join(project, 'module.json'), JSON.stringify(manifest));
  packBundle({
    project: { dir: project, manifest, server: null, ui: null },
    binPath: null,
    feDir: null,
    outDir: join(dir, 'dist', 'modules'),
  });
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

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('publishCommand', () => {
  it('releases the bundle on its own tag with its checksum beside it', async () => {
    pack('tv.acme.notes', '0.2.0');

    const code = await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(code).toBe(0);
    expect(gh.releases.get('tv.acme.notes@0.2.0')?.release.assets.map((a) => a.name)).toEqual([
      'tv.acme.notes.kmod',
      'tv.acme.notes.kmod.sha256',
    ]);
    expect(gh.releases.get('tv.acme.notes@0.2.0')?.files.get('tv.acme.notes.kmod')).toEqual(kmod());
  });

  it('serves a registry from gh-pages whose artifact is the released bundle', async () => {
    pack('tv.acme.notes', '0.2.0');

    await publishCommand({ dirs: [], cwd: dir }, deps());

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

    await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(gh.branches.get('gh-pages')?.get('index.html')).toContain(
      '<title>Acme &lt;notes&gt; &amp; &quot;co&quot;</title>',
    );
  });

  it('signs the artifact with the key it creates on the first publish', async () => {
    pack('tv.acme.notes', '0.2.0');

    await publishCommand({ dirs: [], cwd: dir }, deps());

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
    await publishCommand({ dirs: [], cwd: dir }, deps());
    rmSync(keyPath());
    pack('tv.acme.notes', '0.2.0');

    const code = await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(code).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('a server that installed it refuses a version signed by another key'),
    );
    expect(gh.releases.has('tv.acme.notes@0.2.0')).toBe(false);
  });

  it('creates no key on a dry run and says it would', async () => {
    pack('tv.acme.notes', '0.2.0');

    await publishCommand({ dirs: [], cwd: dir, dryRun: true }, deps(null));

    expect(existsSync(keyPath())).toBe(false);
    expect(console.log).toHaveBeenCalledWith(
      `  create a signing key at ${keyPath()} and sign every bundle with it`,
    );
  });

  it('turns GitHub Pages on for the branch and prints the URL to add', async () => {
    pack('tv.acme.notes', '0.2.0');

    await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(gh.site?.source).toEqual({ branch: 'gh-pages', path: '/' });
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('registry: https://acme.github.io/kroma-notes/registry.json'),
    );
  });

  it('writes nothing on a dry run and still prints every step', async () => {
    pack('tv.acme.notes', '0.2.0');

    const code = await publishCommand({ dirs: [], cwd: dir, dryRun: true }, deps(null));

    expect(code).toBe(0);
    expect(gh.releases.size).toBe(0);
    expect(gh.commits).toEqual([]);
    expect(gh.site).toBeNull();
    expect(console.log).toHaveBeenCalledWith(
      '  release  tv.acme.notes@0.2.0 on github.com/acme/kroma-notes',
    );
    expect(console.log).toHaveBeenCalledWith('  pages    serve gh-pages on GitHub Pages');
  });

  it('refuses a version already released with other content and writes nothing', async () => {
    pack('tv.acme.notes', '0.2.0', { description: 'first' });
    seedRelease(gh, 'tv.acme.notes@0.2.0', [{ name: 'tv.acme.notes.kmod', bytes: kmod() }]);
    pack('tv.acme.notes', '0.2.0', { description: 'second' });

    const code = await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(code).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('tv.acme.notes@0.2.0 is already released with other content'),
    );
    expect(gh.commits).toEqual([]);
  });

  it('uploads nothing again when the same bundle was already released', async () => {
    pack('tv.acme.notes', '0.2.0');
    seedRelease(gh, 'tv.acme.notes@0.2.0', [{ name: 'tv.acme.notes.kmod', bytes: kmod() }]);

    const code = await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(code).toBe(0);
    expect(gh.releases.get('tv.acme.notes@0.2.0')?.release.assets).toHaveLength(1);
    expect(gh.commits).toHaveLength(1);
  });

  it('keeps the versions published before when it publishes the next one', async () => {
    pack('tv.acme.notes', '0.1.0');
    await publishCommand({ dirs: [], cwd: dir }, deps());
    pack('tv.acme.notes', '0.2.0');

    await publishCommand({ dirs: [], cwd: dir }, deps());

    const record = ModuleRecord.parse(served('m/tv.acme.notes.json'));
    expect(record.latest).toBe('0.2.0');
    expect(Object.keys(record.versions)).toEqual(['0.1.0', '0.2.0']);
  });

  it('keeps the modules of the registry it did not build this time', async () => {
    pack('tv.acme.other', '1.0.0');
    await publishCommand({ dirs: [], cwd: dir }, deps());
    rmSync(join(dir, 'dist'), { recursive: true });
    pack('tv.acme.notes', '0.2.0');

    await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(RegistryDescriptor.parse(served('registry.json')).modules).toEqual([
      'tv.acme.notes',
      'tv.acme.other',
    ]);
  });

  it('refuses a version older than the one the registry serves', async () => {
    pack('tv.acme.notes', '0.2.0');
    await publishCommand({ dirs: [], cwd: dir }, deps());
    pack('tv.acme.notes', '0.1.0');

    const code = await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(code).toBe(1);
    expect(gh.releases.has('tv.acme.notes@0.1.0')).toBe(false);
  });

  it('refuses a repository whose Pages site is built from another branch', async () => {
    pack('tv.acme.notes', '0.2.0');
    gh.site = {
      html_url: 'https://acme.github.io/kroma-notes/',
      build_type: 'legacy',
      source: { branch: 'main', path: '/docs' },
    };

    await expect(publishCommand({ dirs: [], cwd: dir }, deps())).rejects.toThrow(
      'is built from main/docs',
    );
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

  it('serves the registry at the address of a Pages site that is already on', async () => {
    pack('tv.acme.notes', '0.2.0');
    gh.site = {
      html_url: 'https://modules.acme.org/',
      build_type: 'legacy',
      source: { branch: 'gh-pages', path: '/' },
    };

    await publishCommand({ dirs: [], cwd: dir }, deps());

    expect(RegistryDescriptor.parse(served('registry.json')).url).toBe('https://modules.acme.org');
  });
});
