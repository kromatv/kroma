import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Manifest, signedMessage, verifySignature } from '@kromatv/registry';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bundle } from '../bundle/read';
import { createSigner, loadSigner, localSigner, signingKeyPath } from './signing';

let dir: string;

const SHA = 'ab'.repeat(32);

function bundle(): Bundle {
  return {
    manifest: Manifest.parse({
      schemaVersion: 3,
      id: 'tv.acme.notes',
      name: 'Notes',
      version: '0.2.0',
      library: true,
    }),
    file: 'tv.acme.notes.kmod',
    path: '/nowhere/tv.acme.notes.kmod',
    size: 1,
    sha256: SHA,
    contentHash: SHA,
  };
}

const ed25519Pem = () =>
  generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

const x25519Pem = () =>
  generateKeyPairSync('x25519').privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-signing-'));
  vi.stubEnv('CI', '');
  vi.stubEnv('KROMA_SIGNING_KEY', '');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('signing a bundle', () => {
  it('signs the id, the version and the digest with the key from the environment', async () => {
    vi.stubEnv('KROMA_SIGNING_KEY', ed25519Pem());

    const signed = loadSigner(join(dir, 'none.pem'))?.sign(bundle());

    expect(signed?.signature?.publicKey).toMatch(/^ed25519-/);
    expect(
      signed?.signature &&
        (await verifySignature(signed.signature, signedMessage('tv.acme.notes', '0.2.0', SHA))),
    ).toBe(true);
  });

  it('creates a key only its owner reads, and loads the same one back', () => {
    const path = join(dir, 'kroma', 'signing-key.pem');

    const created = createSigner(path);

    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(loadSigner(path)?.publicKey).toBe(created.publicKey);
    expect(created.from).toBe(path);
  });

  it('has no key when neither the environment nor the file holds one', () => {
    expect(loadSigner(join(dir, 'none.pem'))).toBeNull();
  });

  it('refuses a key that is not Ed25519', () => {
    const path = join(dir, 'other.pem');
    writeFileSync(path, x25519Pem());
    vi.stubEnv('KROMA_SIGNING_KEY', 'not a key');

    expect(() => loadSigner(path)).toThrow('KROMA_SIGNING_KEY does not hold an Ed25519');
    vi.stubEnv('KROMA_SIGNING_KEY', '');
    expect(() => loadSigner(path)).toThrow(`${path} does not hold an Ed25519`);
  });

  it('creates no key on CI, where it would be lost with the runner', () => {
    vi.stubEnv('CI', 'true');
    const path = join(dir, 'signing-key.pem');

    expect(() => createSigner(path)).toThrow('no signing key on this CI run');
    expect(existsSync(path)).toBe(false);
  });

  it('keeps the key beside the CLI configuration', () => {
    vi.stubEnv('XDG_CONFIG_HOME', dir);

    expect(signingKeyPath()).toBe(join(dir, 'kroma', 'signing-key.pem'));
    expect(localSigner.path).toBe(join(dir, 'kroma', 'signing-key.pem'));
    expect(localSigner.load()).toBeNull();
    expect(localSigner.create().from).toBe(join(dir, 'kroma', 'signing-key.pem'));
  });
});
