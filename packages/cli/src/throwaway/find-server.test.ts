import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { findRepo, findServer, imageFor } from './find-server';

const work = mkdtempSync(join(tmpdir(), 'kroma-find-server-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

function tree(crate: string): string {
  const root = mkdtempSync(join(work, 'root-'));
  mkdirSync(join(root, 'server'));
  mkdirSync(join(root, 'modules', 'tv.acme.notes'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'server', 'Cargo.toml'), `[package]\nname = "${crate}"\n`);
  return root;
}

const docker = (command: string) => command === 'docker';
const nothing = () => false;

beforeEach(() => {
  vi.stubEnv('KROMA_SERVER_BIN', undefined);
});

describe('findRepo', () => {
  it('finds the checkout a module sits in', () => {
    const root = tree('kroma-server');

    expect(findRepo(join(root, 'modules', 'tv.acme.notes'))).toBe(root);
  });

  it('passes over a project whose server crate is another one', () => {
    const root = tree('acme-server');

    expect(findRepo(join(root, 'modules', 'tv.acme.notes'))).toBeNull();
  });
});

describe('findServer', () => {
  it('runs the binary the flag names before anything else', () => {
    vi.stubEnv('KROMA_SERVER_BIN', '/env/kroma-server');

    const launch = findServer({ serverBin: '/flag/kroma-server' }, '/repo', docker);

    expect(launch).toEqual({ kind: 'binary', path: '/flag/kroma-server', repo: '/repo' });
  });

  it('runs the binary KROMA_SERVER_BIN names when no flag does', () => {
    vi.stubEnv('KROMA_SERVER_BIN', ' /env/kroma-server ');

    expect(findServer({}, null, nothing)).toEqual({
      kind: 'binary',
      path: '/env/kroma-server',
      repo: null,
    });
  });

  it('runs the image the flag names even inside the repository', () => {
    const launch = findServer({ serverImage: 'ghcr.io/kromatv/kroma:0.1.39' }, '/repo', docker);

    expect(launch).toEqual({ kind: 'docker', image: 'ghcr.io/kromatv/kroma:0.1.39' });
  });

  it('builds from source inside the repository, even with Docker installed', () => {
    expect(findServer({}, '/repo', docker)).toEqual({ kind: 'source', repo: '/repo' });
  });
});

describe('imageFor', () => {
  it('runs the last stable server, and the last build of main for a canary', () => {
    expect(imageFor('0.1.40')).toBe('ghcr.io/kromatv/kroma:stable');
    expect(imageFor('0.1.41-canary.3669757')).toBe('ghcr.io/kromatv/kroma:latest');
  });
});
