import { describe, expect, it } from 'vitest';
import { concreteDep, standaloneCargoToml } from './standalone-cargo';

const WORKSPACE = {
  package: { edition: '2021', 'rust-version': '1.88', license: 'MIT' },
  dependencies: {
    'kroma-module-manifest': { path: 'crates/kroma-module-manifest' },
    'kroma-sqlite': { path: 'crates/kroma-sqlite' },
    'kroma-testing': { path: 'crates/kroma-testing' },
    'kroma-engine': { path: 'crates/kroma-engine' },
    serde: { version: '1', features: ['derive'] },
  },
};

const MEMBER = `[package]
name = "kroma-module-sdk"
version = "0.1.0"
edition.workspace = true
rust-version.workspace = true
license.workspace = true

[dependencies]
kroma-module-manifest = { workspace = true }
kroma-sqlite = { workspace = true, optional = true }
kroma-testing = { workspace = true, optional = true }
# The scratch folders of a test.
serde = { workspace = true }

[features]
storage = ["dep:kroma-sqlite", "kroma-module-host/storage"]

[dev-dependencies]
kroma-testing = { workspace = true }
`;

describe('concreteDep', () => {
  it('takes the version and the features the workspace declares', () => {
    expect(concreteDep('serde', { workspace: true }, { version: '1', features: ['derive'] })).toBe(
      '{ version = "1", features = ["derive"] }',
    );
  });

  it('reads a bare string workspace spec as a version', () => {
    expect(concreteDep('anyhow', { workspace: true }, '1')).toBe('{ version = "1" }');
  });

  it('keeps what the member added on top, optional included', () => {
    expect(
      concreteDep('tokio', { workspace: true, optional: true }, { version: '1', features: ['rt'] }),
    ).toBe('{ version = "1", features = ["rt"], optional = true }');
  });

  it('merges the two feature lists without repeating a name', () => {
    expect(
      concreteDep(
        'chrono',
        { workspace: true, features: ['clock', 'serde'] },
        { version: '0.4', features: ['clock', 'std'] },
      ),
    ).toBe('{ version = "0.4", features = ["clock", "std", "serde"] }');
  });

  it('turns a closure crate into a sibling path carrying no version', () => {
    expect(
      concreteDep(
        'kroma-sqlite',
        { workspace: true, optional: true },
        { path: 'crates/kroma-sqlite', version: '0.1.0' },
      ),
    ).toBe('{ path = "../kroma-sqlite", optional = true }');
  });
});

describe('standaloneCargoToml', () => {
  const out = standaloneCargoToml(MEMBER, WORKSPACE);

  it('inlines the package fields the member inherited from the workspace', () => {
    expect(out).toContain('edition = "2021"');
    expect(out).toContain('rust-version = "1.88"');
    expect(out).toContain('license = "MIT"');
    expect(out).not.toContain('.workspace = true');
  });

  it('rewrites every workspace dependency as the spec it stood for', () => {
    expect(out).toContain('kroma-module-manifest = { path = "../kroma-module-manifest" }');
    expect(out).toContain('kroma-sqlite = { path = "../kroma-sqlite", optional = true }');
    expect(out).toContain('serde = { version = "1", features = ["derive"] }');
  });

  it('drops the dev-dependencies table whole', () => {
    expect(out).not.toContain('[dev-dependencies]');
  });

  it('drops a benchmark, whose code does not ship, and keeps what follows it', () => {
    const measured = '[package]\nname = "a"\n\n[[bench]]\nname = "speed"\n\n[dependencies]\n';

    expect(standaloneCargoToml(measured, WORKSPACE)).toBe(
      '[package]\nname = "a"\n\n[dependencies]\n',
    );
  });

  it('keeps the features and the comments as they stand', () => {
    expect(out).toContain('storage = ["dep:kroma-sqlite", "kroma-module-host/storage"]');
    expect(out).toContain('# The scratch folders of a test.\nserde = {');
  });

  it('refuses a crate the SDK does not ship', () => {
    expect(() =>
      standaloneCargoToml('[dependencies]\nkroma-engine = { workspace = true }\n', WORKSPACE),
    ).toThrow('kroma-engine does not ship in the SDK: add it to the closure');
  });

  it('ends on one line break, however many blank lines the manifest ends with', () => {
    const manifest = '[package]\nname = "a"\n\n[dependencies]\nlog = "1"\n\n\n';

    expect(standaloneCargoToml(manifest, WORKSPACE)).toBe(
      '[package]\nname = "a"\n\n[dependencies]\nlog = "1"\n',
    );
  });

  it('refuses a dependency the workspace never declared', () => {
    expect(() =>
      standaloneCargoToml('[dependencies]\nmystery = { workspace = true }\n', WORKSPACE),
    ).toThrow(/mystery is not in \[workspace\.dependencies\]/);
  });
});
