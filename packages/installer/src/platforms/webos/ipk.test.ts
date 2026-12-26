import { mkdtemp, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { ipkAppId } from './ipk';
import { controlArchive, ipkBytes } from './ipk.fixture';

const OVERSIZED = Buffer.from(gzipSync(Buffer.alloc(16)));
OVERSIZED.writeUInt32LE(2 * 1024 * 1024, OVERSIZED.length - 4);
const CUT_SHORT = gzipSync(gunzipSync(controlArchive()).subarray(0, 512));

let scratch: string;

const written = async (bytes: Buffer) => {
  const path = join(scratch, 'KROMA-webos-0.1.40.ipk');
  await writeFile(path, bytes);
  return path;
};

beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'kroma-ipk-'));
});

describe('ipkAppId', () => {
  it('reads the native app id from the control file', async () => {
    expect(await ipkAppId(await written(ipkBytes()))).toBe('tv.kroma.app');
  });

  it('reads the web app id from a package ares-package wrote', async () => {
    const path = await written(ipkBytes({ control: 'Package: tv.kroma.webos\nVersion: 0.1.33\n' }));

    expect(await ipkAppId(path)).toBe('tv.kroma.webos');
  });

  it('finds a control file named without the leading ./', async () => {
    expect(await ipkAppId(await written(ipkBytes({ controlName: 'control' })))).toBe(
      'tv.kroma.app',
    );
  });

  it('steps over a member of odd length to the control archive', async () => {
    const members: [string, Uint8Array][] = [
      ['debian-binary', Buffer.from('2.0')],
      ['control.tar.gz', controlArchive()],
    ];

    expect(await ipkAppId(await written(ipkBytes({ members })))).toBe('tv.kroma.app');
  });

  it('refuses a file that is not an .ipk', async () => {
    await expect(ipkAppId(await written(Buffer.from('PK\u0003\u0004')))).rejects.toThrow(
      'not an .ipk',
    );
  });

  it('refuses a control file that names no package', async () => {
    const path = await written(ipkBytes({ control: 'Version: 0.1.40\n' }));

    await expect(ipkAppId(path)).rejects.toThrow('names no usable app id in its control file');
  });

  it('refuses an id that could break out of the command the set runs', async () => {
    const path = await written(ipkBytes({ control: "Package: tv.kroma.app';reboot\n" }));

    await expect(ipkAppId(path)).rejects.toThrow('names no usable app id in its control file');
  });

  it('refuses a file far larger than any package', async () => {
    const path = await written(ipkBytes());
    await truncate(path, 512 * 1024 * 1024 + 1);

    await expect(ipkAppId(path)).rejects.toThrow('is too large to be an .ipk');
  });

  it('refuses a package cut short before its control archive', async () => {
    const path = await written(ipkBytes().subarray(0, 140));

    await expect(ipkAppId(path)).rejects.toThrow('the .ipk holds no control.tar.gz');
  });

  it.each([
    ['nothing in it', Buffer.from('gz'), 'is empty'],
    ['more than a megabyte to unpack', OVERSIZED, 'is too large'],
    ['no control file in it', controlArchive(undefined, './postinst'), 'holds no control'],
    ['one file, of the longest name', controlArchive('', 'c'.repeat(100)), 'holds no control'],
    ['a control file cut short', CUT_SHORT, 'holds no control'],
  ])('refuses a control archive with %s', async (_, archive, refusal) => {
    const path = await written(ipkBytes({ members: [['control.tar.gz', archive]] }));

    await expect(ipkAppId(path)).rejects.toThrow(`the .ipk's control.tar.gz ${refusal}`);
  });
});
