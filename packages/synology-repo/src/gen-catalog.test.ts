// `gen-catalog.ts` does its work as it is imported.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function makeSpk(
  dir: string,
  name: string,
  info: Record<string, string>,
  { retina = true }: { retina?: boolean } = {},
): string {
  const staging = join(dir, `staging-${name}`);
  mkdirSync(staging, { recursive: true });
  writeFileSync(
    join(staging, 'INFO'),
    `${Object.entries(info)
      .map(([k, v]) => `${k}="${v}"`)
      .join('\n')}\n`,
  );
  // A PNG header is enough: the script copies the bytes.
  const members = ['INFO', 'PACKAGE_ICON.PNG'];
  writeFileSync(join(staging, 'PACKAGE_ICON.PNG'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (retina) {
    writeFileSync(join(staging, 'PACKAGE_ICON_256.PNG'), Buffer.from([0x89, 0x50, 0x4e, 0x48]));
    members.push('PACKAGE_ICON_256.PNG');
  }
  const spk = join(dir, name);
  execFileSync('tar', ['-cf', spk, '-C', staging, ...members]);
  return spk;
}

const BASE_INFO = {
  package: 'kroma',
  version: '1.2.3',
  displayname: 'KROMA',
  description: 'Your library, everywhere.',
  arch: 'x86_64',
  os_min_ver: '7.0-40000',
};

let work: string;
const savedEnv = { ...process.env };

async function generate(env: Record<string, string | undefined>) {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('CATALOG_')) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, env);
  // A fresh registry each run: the script does its work as it is imported.
  vi.resetModules();
  await import('./gen-catalog');

  const outDir = env.CATALOG_OUT_DIR as string;
  const catalogName = env.CATALOG_NAME ?? 'catalog.json';
  return {
    catalog: JSON.parse(readFileSync(join(outDir, catalogName), 'utf8')),
    landing: readFileSync(join(outDir, 'index.html'), 'utf8'),
    outDir,
  };
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'kroma-syno-'));
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('CATALOG_')) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, savedEnv);
});

describe('the catalog entry', () => {
  it('is built from the .spk itself, so it can never disagree with it', async () => {
    const spk = makeSpk(work, 'kroma.spk', BASE_INFO);
    const { catalog } = await generate({
      CATALOG_SPK: spk,
      CATALOG_DOWNLOAD_URL: 'https://github.test/releases/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
    });

    const entry = catalog.packages[0];
    expect(entry.package).toBe('kroma');
    expect(entry.version).toBe('1.2.3');
    expect(entry.dname).toBe('KROMA');
    expect(entry.desc).toBe('Your library, everywhere.');
    expect(entry.firmware).toBe('7.0-40000');
    expect(entry.size).toBe(readFileSync(spk).byteLength);
    expect(entry.md5).toMatch(/^[0-9a-f]{32}$/);
    expect(entry.link).toBe('https://github.test/releases/kroma.spk');
  });

  it('omits the two fields that make DSM hide the row', async () => {
    // DSM hides a package with `model: []`, or `beta: true` from a dynamic source.
    const { catalog } = await generate({
      CATALOG_SPK: makeSpk(work, 'kroma.spk', BASE_INFO),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
      CATALOG_BETA: 'true',
    });

    const entry = catalog.packages[0];
    expect(entry).not.toHaveProperty('model');
    expect(entry).not.toHaveProperty('beta');
  });

  it('advertises a nightly exactly as the .spk stamps it', async () => {
    const { catalog } = await generate({
      CATALOG_SPK: makeSpk(work, 'nightly.spk', { ...BASE_INFO, version: '1.2.3.4567' }),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
    });
    expect(catalog.packages[0].version).toBe('1.2.3.4567');
  });

  it('drops the redundant suffix of the older doubly-stamped form', async () => {
    const { catalog } = await generate({
      CATALOG_SPK: makeSpk(work, 'legacy.spk', { ...BASE_INFO, version: '1.2.3.4567-4567' }),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
    });
    expect(catalog.packages[0].version).toBe('1.2.3.4567');
  });

  it('leaves a stable three-segment version untouched', async () => {
    const { catalog } = await generate({
      CATALOG_SPK: makeSpk(work, 'stable.spk', { ...BASE_INFO, version: '2.0.1' }),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
    });
    expect(catalog.packages[0].version).toBe('2.0.1');
  });
});

describe('the published files', () => {
  it('writes the catalog, the icon and a landing page', async () => {
    const { outDir, landing } = await generate({
      CATALOG_SPK: makeSpk(work, 'kroma.spk', BASE_INFO),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
    });

    expect(existsSync(join(outDir, 'catalog.json'))).toBe(true);
    expect(existsSync(join(outDir, 'index.html'))).toBe(true);
    expect(readFileSync(join(outDir, 'kroma.png'))).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x48]));
    expect(landing).toContain('KROMA');
    expect(landing).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });

  it('points the thumbnails at the pages URL without a doubled slash', async () => {
    const { catalog } = await generate({
      CATALOG_SPK: makeSpk(work, 'kroma.spk', BASE_INFO),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo///',
      CATALOG_OUT_DIR: join(work, 'out'),
    });
    expect(catalog.packages[0].thumbnail).toEqual(['https://pages.test/repo/kroma.png']);
    expect(catalog.packages[0].thumbnail_retina).toEqual(['https://pages.test/repo/kroma.png']);
  });

  it('names the catalog file so a beta channel can sit beside the stable one', async () => {
    const { outDir } = await generate({
      CATALOG_SPK: makeSpk(work, 'kroma.spk', BASE_INFO),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
      CATALOG_NAME: 'nightly.json',
      CATALOG_BETA: 'true',
    });
    expect(existsSync(join(outDir, 'nightly.json'))).toBe(true);
    expect(existsSync(join(outDir, 'catalog.json'))).toBe(false);
  });

  it('falls back to the plain icon when the .spk has no 256px one', async () => {
    const { outDir } = await generate({
      CATALOG_SPK: makeSpk(work, 'old.spk', BASE_INFO, { retina: false }),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
    });
    expect(readFileSync(join(outDir, 'kroma.png'))).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  });

  it('uses an explicitly supplied icon over the one inside the .spk', async () => {
    const override = join(work, 'brand.png');
    writeFileSync(override, Buffer.from([1, 2, 3, 4, 5]));
    const { outDir } = await generate({
      CATALOG_SPK: makeSpk(work, 'kroma.spk', BASE_INFO),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
      CATALOG_ICON: override,
    });
    expect(readFileSync(join(outDir, 'kroma.png'))).toEqual(Buffer.from([1, 2, 3, 4, 5]));
  });
});

describe('configuration', () => {
  it('refuses to run without the URLs it cannot invent', async () => {
    await expect(
      generate({
        CATALOG_SPK: makeSpk(work, 'kroma.spk', BASE_INFO),
        CATALOG_PAGES_URL: 'https://pages.test/repo',
        CATALOG_OUT_DIR: join(work, 'out'),
      }),
    ).rejects.toThrow(/CATALOG_DOWNLOAD_URL/);
  });

  it('carries the maintainer details through, with defaults', async () => {
    const { catalog } = await generate({
      CATALOG_SPK: makeSpk(work, 'kroma.spk', BASE_INFO),
      CATALOG_DOWNLOAD_URL: 'https://github.test/kroma.spk',
      CATALOG_PAGES_URL: 'https://pages.test/repo',
      CATALOG_OUT_DIR: join(work, 'out'),
      CATALOG_MAINTAINER: 'Someone',
    });
    const entry = catalog.packages[0];
    expect(entry.maintainer).toBe('Someone');
    expect(entry.distributor).toBe('Someone');
    expect(entry.changelog).toMatch(/^https:\/\//);
  });
});
