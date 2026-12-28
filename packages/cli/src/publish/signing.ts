import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
  sign,
} from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type ArtifactSignature, publicKeyText, signedMessage } from '@kromatv/registry';
import type { Bundle } from '../bundle/read';
import { configDir } from '../config';

/** One Ed25519 key that signs bundles, and where it was read from. */
export interface Signer {
  publicKey: string;
  from: string;
  sign: (bundle: Bundle) => Bundle;
  signRelease: (release: Release) => ArtifactSignature;
}

/** What a signature covers: one version of a module, by its bundle's checksum. */
export interface Release {
  id: string;
  version: string;
  sha256: string;
}

/** Where `kroma publish` finds its key, so a test can stand in for the disk. */
export interface SignerSource {
  path: string;
  load: () => Signer | null;
  create: () => Signer;
}

const ENV_KEY = 'KROMA_SIGNING_KEY';

/** `~/.config/kroma/signing-key.pem`, beside the CLI's own config. */
export function signingKeyPath(): string {
  return join(configDir(), 'signing-key.pem');
}

function signerOf(privateKey: KeyObject, from: string): Signer {
  const spki = createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
  const publicKey = publicKeyText(spki.subarray(-32));
  const signRelease = ({ id, version, sha256 }: Release): ArtifactSignature => {
    const value = sign(null, signedMessage(id, version, sha256), privateKey).toString('base64');
    return { publicKey, value };
  };
  return {
    publicKey,
    from,
    signRelease,
    sign: (bundle) => {
      const { id, version } = bundle.manifest;
      return { ...bundle, signature: signRelease({ id, version, sha256: bundle.sha256 }) };
    },
  };
}

function parsedKey(pem: string): KeyObject | null {
  try {
    return createPrivateKey(pem);
  } catch {
    return null;
  }
}

function keyFrom(pem: string, from: string): Signer {
  const key = parsedKey(pem);
  if (key?.asymmetricKeyType !== 'ed25519') {
    throw new Error(`${from} does not hold an Ed25519 private key in PEM`);
  }
  return signerOf(key, from);
}

/** The author's key: `KROMA_SIGNING_KEY` (the PEM itself), else the key file at
 *  `path`, else `null`. */
export function loadSigner(path = signingKeyPath()): Signer | null {
  const env = process.env[ENV_KEY]?.trim();
  if (env) {
    return keyFrom(env, ENV_KEY);
  }
  return existsSync(path) ? keyFrom(readFileSync(path, 'utf8'), path) : null;
}

/** A new key written to `path`, readable by its owner only. Refused on CI, where
 *  it would be lost with the runner and every later version signed by another. */
export function createSigner(path = signingKeyPath()): Signer {
  if (process.env.CI) {
    throw new Error(
      `no signing key on this CI run: publish once from your computer, which creates ~/.config/kroma/signing-key.pem, then set ${ENV_KEY} to the content of that file`,
    );
  }
  const { privateKey } = generateKeyPairSync('ed25519');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, privateKey.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600 });
  chmodSync(path, 0o600);
  return signerOf(privateKey, path);
}

/** The key of `source`, created when it has none yet, which it says. */
export function signerOn(source: SignerSource): Signer {
  const signer = source.load() ?? source.create();
  console.log(`signing with ${signer.publicKey} (${signer.from})`);
  return signer;
}

/** The key on this machine. */
export const localSigner: SignerSource = {
  get path() {
    return signingKeyPath();
  },
  load: () => loadSigner(),
  create: () => createSigner(),
};
