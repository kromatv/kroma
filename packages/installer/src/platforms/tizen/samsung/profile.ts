import type { X509Certificate } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pemCertificates } from '../certificate/signing-key';
import type { SigningProfile } from '../profiles';

/** Where the certificates this tool got from Samsung are kept. */
export const SAMSUNG_PROFILE = join(homedir(), '.kroma', 'certificates', 'samsung');

export const SAMSUNG_FILES = {
  authorKey: join(SAMSUNG_PROFILE, 'author.key'),
  authorChain: join(SAMSUNG_PROFILE, 'author.pem'),
  distributorKey: join(SAMSUNG_PROFILE, 'distributor.key'),
  distributorChain: join(SAMSUNG_PROFILE, 'distributor.pem'),
  deviceProfile: join(SAMSUNG_PROFILE, 'device-profile.xml'),
} as const;

const DEVICE_ID = /(?<=URN:tizen:deviceid=)[A-Za-z0-9]+/g;

/** The profile Samsung issued to this tool, once both of its halves are kept. */
export function readSamsungProfile(): SigningProfile | null {
  const { authorKey, authorChain, distributorKey, distributorChain } = SAMSUNG_FILES;
  const kept = [authorKey, authorChain, distributorKey, distributorChain];
  if (!kept.every((path) => existsSync(path))) {
    return null;
  }
  return {
    name: 'samsung',
    author: { key: authorKey, chain: authorChain },
    distributor: { key: distributorKey, chain: distributorChain },
  };
}

/** The device ids a subject alternative name lists, as a distributor certificate carries them. */
export function duidsIn(subjectAltName: string | undefined): string[] {
  return [...(subjectAltName ?? '').matchAll(DEVICE_ID)].map(([duid]) => duid);
}

function keptLeaf(chain: string): X509Certificate | undefined {
  return existsSync(chain) ? pemCertificates(readFileSync(chain, 'utf8'))[0] : undefined;
}

/** When the leaf of a kept chain stops being valid, or null when none is kept. */
export function keptUntil(chain: string): Date | null {
  const leaf = keptLeaf(chain);
  return leaf ? new Date(leaf.validTo) : null;
}

/** Whether the certificates Samsung issued to this tool sign for a set today. */
export function coversSet(duid: string): boolean {
  const { authorChain, distributorChain } = SAMSUNG_FILES;
  const valid = [authorChain, distributorChain]
    .map(keptUntil)
    .every((until) => until !== null && until > new Date());
  return valid && keptDuids().includes(duid);
}

/** The sets the kept distributor certificate was issued for. */
export function keptDuids(): string[] {
  return duidsIn(keptLeaf(SAMSUNG_FILES.distributorChain)?.subjectAltName);
}
