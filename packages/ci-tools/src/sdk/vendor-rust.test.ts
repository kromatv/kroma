import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CLOSURE } from './crate-closure';
import { vendorRust } from './vendor-rust';

const CRATE = (name: string) => `[package]
name = "${name}"
version = "0.0.1"
edition.workspace = true
rust-version.workspace = true
license.workspace = true

[dependencies]
serde = { workspace = true }
`;

const ROOT = mkdtempSync(join(tmpdir(), 'kroma-vendor-'));

function seedServer(dir: string, crates: readonly string[]): string {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'Cargo.toml'),
    `[workspace.package]
edition = "2021"
rust-version = "1.88"
license = "MIT"

[workspace.dependencies]
serde = { version = "1", features = ["derive"] }
`,
  );
  for (const crate of crates) {
    mkdirSync(join(dir, 'crates', crate, 'src'), { recursive: true });
    writeFileSync(join(dir, 'crates', crate, 'Cargo.toml'), CRATE(crate));
    writeFileSync(join(dir, 'crates', crate, 'src', 'lib.rs'), '');
  }
  return dir;
}

const SERVER = seedServer(join(ROOT, 'server'), CLOSURE);
mkdirSync(join(SERVER, 'crates', 'kroma-sqlite', 'tests'));
writeFileSync(join(SERVER, 'crates', 'kroma-sqlite', 'tests', 'round_trip.rs'), '');

afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

describe('vendorRust', () => {
  const out = join(ROOT, 'rust');
  const written = vendorRust({ serverDir: SERVER, outDir: out, version: '0.1.40' });

  it('copies the whole closure and stamps the SDK version on every crate', () => {
    expect(written).toEqual([...CLOSURE]);
    for (const crate of CLOSURE) {
      expect(readFileSync(join(out, crate, 'Cargo.toml'), 'utf8')).toContain('version = "0.1.40"');
    }
  });

  it('leaves a cargo workspace whose members are the crates it wrote', () => {
    expect(readFileSync(join(out, 'Cargo.toml'), 'utf8')).toContain(
      `members = [${CLOSURE.map((c) => `"${c}"`).join(', ')}]`,
    );
  });

  it('takes the sources and not the test tree beside them', () => {
    expect(existsSync(join(out, 'kroma-sqlite', 'src', 'lib.rs'))).toBe(true);
    expect(existsSync(join(out, 'kroma-sqlite', 'tests'))).toBe(false);
  });

  it('refuses a closure crate the repository has not got', () => {
    const bare = seedServer(join(ROOT, 'bare'), CLOSURE.slice(1));

    expect(() =>
      vendorRust({ serverDir: bare, outDir: join(ROOT, 'bare-rust'), version: '0.1.40' }),
    ).toThrow(/no crate at .*crates\/kroma$/);
  });
});
