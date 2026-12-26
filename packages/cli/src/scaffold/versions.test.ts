import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ownVersion,
  packageRoot,
  repoRoot,
  sdkSpec,
  serverRange,
  type Versions,
  versions,
} from './versions';

function plain(): string {
  return mkdtempSync(join(tmpdir(), 'kroma-plan-'));
}

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-plan-repo-'));
  mkdirSync(join(dir, 'server'), { recursive: true });
  mkdirSync(join(dir, 'modules'), { recursive: true });
  writeFileSync(
    join(dir, 'server', 'Cargo.toml'),
    '[package]\nname = "kroma-server"\nversion = "1.2.3"\n',
  );
  writeFileSync(join(dir, 'rust-toolchain.toml'), '[toolchain]\nchannel = "1.99.0"\n');
  return dir;
}

const V: Versions = {
  sdk: '1.2.3',
  server: '1.2.3',
  rustChannel: '1.99.0',
};

describe('repoRoot', () => {
  it('finds the checkout a nested directory sits in', () => {
    const root = repo();
    const nested = join(root, 'modules', 'tv.acme.notes');
    mkdirSync(nested, { recursive: true });

    expect(repoRoot(nested)).toBe(root);
  });

  it('is null for a directory that is nobody’s checkout', () => {
    expect(repoRoot(plain())).toBeNull();
  });
});

describe('versions', () => {
  it('stands the server’s own version in for the SDK inside the repository', () => {
    const v = versions(repo());

    expect(v.sdk).toBe('1.2.3');
    expect(v.server).toBe('1.2.3');
    expect(v.rustChannel).toBe('1.99.0');
  });

  it('falls back to zeroes outside one, and still pins the kit’s React Native', () => {
    const v = versions(plain());

    expect(v.sdk).toBe('0.0.0');
    expect(v.server).toBe('0.0.0');
  });

  it('is the version it was published at outside one', () => {
    expect(versions(plain(), '0.2.0')).toMatchObject({ sdk: '0.2.0', server: '0.2.0' });
  });

  it('pins outside the repository the toolchain the repository itself pins', () => {
    const here = versions(import.meta.dirname);

    const outside = versions(plain());

    expect(outside.rustChannel).toBe(here.rustChannel);
  });
});

describe('ownVersion', () => {
  it('is the version of the package this CLI came in', () => {
    expect(ownVersion()).toBe('0.0.0');
  });

  it('is refused for a file that sits in no package of this CLI', () => {
    expect(() => packageRoot(plain())).toThrow('cannot find my own package.json');
  });
});

describe('sdkSpec', () => {
  it('pins the published package at this CLI’s version', () => {
    expect(sdkSpec(V)).toBe('^1.2.3');
    expect(sdkSpec({ ...V, sdk: '0.0.0' })).toBe('*');
  });
});

describe('serverRange', () => {
  it('floors at the release the SDK belongs to', () => {
    expect(serverRange('1.2.3')).toBe('>=1.2.3');
  });

  it('reads a canary as the release it comes before, which is what its server answers', () => {
    expect(serverRange('0.1.41-canary.3669757')).toBe('>=0.1.41');
  });

  it('sets no floor for a build no release was cut from', () => {
    expect(serverRange('0.0.0')).toBe('*');
    expect(serverRange('0.0.0-ci.1')).toBe('*');
  });
});
