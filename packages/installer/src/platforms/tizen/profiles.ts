import { existsSync, readFileSync } from 'node:fs';
import { run } from '../../shared/run';
import { PROFILES_XML, type ProfileKey } from './certificate/profile';
import type { SigningKey } from './certificate/signing-key';

const PROFILE_BLOCK = /<profile\s+name="([^"]*)"\s*>([\s\S]*?)<\/profile>/g;
const PROFILE_ITEM = /<profileitem\b([^>]*)\/>/g;
const ATTRIBUTE = /(\w{1,64})="([^"]*)"/g;
const ACTIVE = /<profiles[^>]*\bactive="([^"]*)"/;
const AUTHOR = '0';
const DISTRIBUTOR = '1';
const KEYCHAIN_TIMEOUT_MS = 20_000;

export interface SigningProfile {
  name: string;
  author: SigningKey;
  distributor?: SigningKey;
}

/** A profile as Tizen Studio keeps one: each key a PKCS#12 and its password. */
export interface StudioProfile extends SigningProfile {
  author: ProfileKey;
  distributor?: ProfileKey;
}

interface RawKey {
  key: string;
  password: string;
}

export interface ParsedProfiles {
  active: string | null;
  profiles: Map<string, Map<string, RawKey>>;
}

export function parseProfiles(xml: string): ParsedProfiles {
  const profiles = new Map<string, Map<string, RawKey>>();
  for (const [, name = '', body = ''] of xml.matchAll(PROFILE_BLOCK)) {
    profiles.set(name, keysOf(body));
  }
  return { active: ACTIVE.exec(xml)?.[1] ?? null, profiles };
}

function keysOf(profile: string): Map<string, RawKey> {
  const keys = new Map<string, RawKey>();
  for (const [, item = ''] of profile.matchAll(PROFILE_ITEM)) {
    const { distributor = '', key, password = '' } = attributesOf(item);
    if (key) {
      keys.set(distributor, { key, password });
    }
  }
  return keys;
}

function attributesOf(item: string): Partial<Record<string, string>> {
  return Object.fromEntries(
    [...item.matchAll(ATTRIBUTE)].map(([, name = '', value = '']) => [name, value]),
  );
}

/**
 * The profile the Tizen tools would sign with, read out of their own file so
 * that signing needs none of those tools. Without a name, the active one.
 */
export async function readProfile(name?: string): Promise<StudioProfile | null> {
  if (!existsSync(PROFILES_XML)) {
    return null;
  }
  const { active, profiles } = parseProfiles(readFileSync(PROFILES_XML, 'utf8'));

  const wanted = name ?? active;
  const keys = wanted ? profiles.get(wanted) : undefined;
  return wanted && keys ? await signingWith(wanted, keys) : null;
}

async function signingWith(
  name: string,
  keys: ReadonlyMap<string, RawKey>,
): Promise<StudioProfile | null> {
  const author = keys.get(AUTHOR);
  if (!author) {
    return null;
  }
  const distributor = keys.get(DISTRIBUTOR);
  return {
    name,
    author: await opened(author),
    ...(distributor && { distributor: await opened(distributor) }),
  };
}

async function opened({ key, password }: RawKey): Promise<ProfileKey> {
  return { archive: key, password: await secret(password) };
}

/**
 * A password as the Tizen tools store it: inline, in a file beside the
 * certificate, or, on macOS, in the login keychain under the name of a file
 * that was never written.
 */
async function secret(value: string): Promise<string> {
  if (!value.endsWith('.pwd')) {
    return value;
  }
  if (existsSync(value)) {
    return readFileSync(value, 'utf8').trim();
  }
  if (process.platform !== 'darwin') {
    return '';
  }

  const { code, output } = await run(['security', 'find-generic-password', '-a', value, '-w'], {
    timeoutMs: KEYCHAIN_TIMEOUT_MS,
  });
  return code === 0 ? output.trim() : '';
}

export const activeProfile = () => readProfile();
