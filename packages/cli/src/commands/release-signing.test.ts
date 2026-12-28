import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type ArtifactSignature,
  hexFromSri,
  signedMessage,
  VersionHistory,
  verifySignature,
} from '@kromatv/registry';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Catalog } from '../bundle/catalog';
import { manifestOf, packLibrary, put } from '../module-files.fixture';
import { createSigner, loadSigner, type SignerSource } from '../publish/signing';
import { type ReleaseOptions, releaseCommand } from './release';

const ID = 'tv.acme.notes';

let dir: string;
let source: SignerSource;

const at = (file: string) => join(dir, 'dist', 'registry', file);

const written = (file: string): unknown => JSON.parse(readFileSync(at(file), 'utf8'));

const catalogued = () => Catalog.parse(written('modules.json')).modules[0]?.artifacts[0];

const recorded = (version: string) =>
  VersionHistory.parse(written('history.json')).modules[ID]?.[version]?.artifacts[0];

function release(version: string, options: ReleaseOptions = {}) {
  const manifest = manifestOf({ id: ID, name: ID, version, library: true });
  packLibrary(join(dir, 'modules', ID), manifest, join(dir, 'dist', 'modules'));
  const published = { published: at('modules.json'), publishedHistory: at('history.json') };
  return releaseCommand({ repo: 'acme/store', cwd: dir, signer: source, ...published, ...options });
}

async function holds(
  version: string,
  sha256: string | undefined,
  signature?: ArtifactSignature | null,
) {
  if (!signature || signature.publicKey !== source.load()?.publicKey) {
    return false;
  }
  return verifySignature(signature, signedMessage(ID, version, sha256 ?? ''));
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-release-signing-'));
  vi.stubEnv('CI', '');
  vi.stubEnv('KROMA_SIGNING_KEY', '');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const path = join(dir, 'key.pem');
  source = { path, load: () => loadSigner(path), create: () => createSigner(path) };
  put(at('modules.json'), { schema: 2, modules: [] });
  put(at('history.json'), { schema: 1, modules: {} });
  await release('0.1.0');
});

describe('releaseCommand, signing', () => {
  it('signs nothing unless asked to', () => {
    expect(catalogued()?.signature).toBeUndefined();
    expect(recorded('0.1.0')?.signature).toBeUndefined();
  });

  it('signs what it packed, and leaves an earlier version as it was published', async () => {
    await release('0.2.0', { sign: true });

    const now = catalogued();
    expect(await holds('0.2.0', now?.sha256, now?.signature)).toBe(true);
    expect(recorded('0.2.0')?.signature).toEqual(now?.signature);
    expect(recorded('0.1.0')?.signature).toBeUndefined();
  });

  it('signs with the key of this computer when it is given no other', async () => {
    vi.stubEnv('XDG_CONFIG_HOME', join(dir, 'config'));

    await release('0.2.0', { sign: true, signer: undefined });

    const own = loadSigner(join(dir, 'config', 'kroma', 'signing-key.pem'));
    expect(catalogued()?.signature?.publicKey).toBe(own?.publicKey);
    expect(own?.publicKey).not.toBe(source.load()?.publicKey);
  });

  it('signs every published version that carried no signature, when asked to', async () => {
    await release('0.2.0', { signPublished: true });

    const earlier = recorded('0.1.0');
    const sha256 = hexFromSri(earlier?.integrity ?? '');
    expect(await holds('0.1.0', sha256, earlier?.signature)).toBe(true);
    expect(await holds('0.2.0', catalogued()?.sha256, catalogued()?.signature)).toBe(true);
  });

  it('signs a module that did not change', async () => {
    await release('0.1.0', { signPublished: true });

    const kept = catalogued();
    expect(await holds('0.1.0', kept?.sha256, kept?.signature)).toBe(true);
  });

  it('keeps the signature a version was published with', async () => {
    await release('0.1.0', { signPublished: true });
    const first = { row: catalogued()?.signature, version: recorded('0.1.0')?.signature };
    const other = join(dir, 'other.pem');
    const signer = { path: other, load: () => null, create: () => createSigner(other) };

    await release('0.1.0', { signPublished: true, signer });

    expect(catalogued()?.signature).toEqual(first.row);
    expect(recorded('0.1.0')?.signature).toEqual(first.version);
  });

  it('asks for no key on a dry run', async () => {
    const code = await release('0.2.0', { sign: true, dryRun: true });

    expect(code).toBe(0);
    expect(source.load()).toBeNull();
  });
});
