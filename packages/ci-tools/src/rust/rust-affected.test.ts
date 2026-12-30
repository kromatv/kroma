import { describe, expect, it } from 'vitest';
import { affected, type Graph, nodesOf, reachesEvery, shards, shardsOnMain } from './rust-affected';

const graph: Graph = {
  server: ['server:kroma-engine', 'server:kroma-module-sdk'],
  'server:kroma-domain': [],
  'server:kroma-engine': ['server:kroma-domain', 'server:kroma-media'],
  'server:kroma-media': ['server:kv1'],
  'server:kv1': [],
  'server:kroma-module-sdk': ['server:kroma-domain'],
  'server:kroma-wasm-host': [],
  'server:kroma-wasm-test-runner': ['server:kroma-wasm-host'],
  'server:kroma-module-audit': ['server:kroma-wasm-host', 'server:kroma-module-sdk'],
};

describe('nodesOf', () => {
  it('places a file in the crate whose build reads it', () => {
    expect(nodesOf('server/crates/kroma-domain/src/lib.rs', graph)).toEqual([
      'server:kroma-domain',
    ]);
    expect(nodesOf('server/src/main.rs', graph)).toEqual(['server']);
    expect(nodesOf('packages/core/src/locales/fr/admin.json', graph)).toEqual([
      'server:kroma-engine',
    ]);
    expect(nodesOf('docs/ci.md', graph)).toEqual([]);
    expect(nodesOf('packages/tv/src/home.tsx', graph)).toEqual([]);
  });

  it('gives the server manifest to every crate, and its lockfile to the binaries it builds', () => {
    expect(nodesOf('server/Cargo.toml', graph)).toHaveLength(9);
    expect(nodesOf('server/Cargo.lock', graph)).toEqual([
      'server',
      'server:kroma-wasm-test-runner',
      'server:kroma-module-audit',
    ]);
  });

  it('sends the toolchain and the CI tools to every crate', () => {
    expect(reachesEvery('rust-toolchain.toml')).toBe(true);
    expect(reachesEvery('packages/ci-tools/src/rust/rust.ts')).toBe(true);
    expect(reachesEvery('packages/ci-tools/src/rust/rust.test.ts')).toBe(false);
    expect(reachesEvery('packages/ci-tools/src/release/plan.ts')).toBe(false);
    expect(reachesEvery('server/src/main.rs')).toBe(false);
  });
});

describe('affected', () => {
  it('runs what links the crate that changed, through the crates between', () => {
    expect(affected(['server/crates/kroma-engine/src/lib.rs'], graph)).toEqual([
      'server',
      'server:kroma-engine',
    ]);
    expect(affected(['server/crates/kroma-domain/src/lib.rs'], graph)).toEqual([
      'server',
      'server:kroma-domain',
      'server:kroma-engine',
      'server:kroma-module-sdk',
      'server:kroma-module-audit',
    ]);
  });

  it('runs everything when the files cannot be listed or the toolchain moved', () => {
    expect(affected('all', graph)).toEqual(Object.keys(graph));
    expect(affected(['rust-toolchain.toml'], graph)).toEqual(Object.keys(graph));
  });

  it('runs nothing for a change no Rust build reads', () => {
    expect(affected(['docs/ci.md'], graph)).toEqual([]);
  });
});

describe('shards', () => {
  it('gives the lint, the tests, the film tests and the component tests a job each', () => {
    expect(shards(['server', 'server:kv1', 'server:kroma-wasm-host'])).toEqual([
      { name: 'server', part: 'core' },
      { name: 'media', part: 'media' },
      { name: 'module host', part: 'host' },
      { name: 'server clippy', part: 'clippy' },
    ]);
  });

  it('leaves the film and the component tests out for a change only the server builds', () => {
    const jobs = shards(affected(['server/src/main.rs'], graph));

    expect(jobs.map((shard) => shard.name)).toEqual(['server', 'server clippy']);
  });

  it('tests what the server does with a film too when a crate that repackages it changed', () => {
    const jobs = shards(affected(['server/crates/kv1/src/lib.rs'], graph));

    expect(jobs.map((shard) => shard.name)).toEqual(['server', 'media', 'server clippy']);
  });

  it('tests only the crates that run components when only they are affected', () => {
    const jobs = shards(['server:kroma-wasm-host', 'server:kroma-module-audit']);

    expect(jobs.map((shard) => shard.name)).toEqual(['module host', 'server clippy']);
  });

  it('has no job for a change no crate reads', () => {
    expect(shards([])).toEqual([]);
  });
});

describe('shardsOnMain', () => {
  it('runs every job for a change that reaches one crate, and none for one that reaches none', () => {
    const jobs = shardsOnMain(affected(['server/src/main.rs'], graph), graph);

    expect(jobs.map((shard) => shard.name)).toEqual([
      'server',
      'media',
      'module host',
      'server clippy',
    ]);
    expect(shardsOnMain([], graph)).toEqual([]);
  });
});
