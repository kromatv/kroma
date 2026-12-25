import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { extractFromSpk, extractIcon, parseInfo, readSpkInfo } from './spk';

const work = mkdtempSync(join(tmpdir(), 'kroma-spk-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

let made = 0;

function spk(members: Record<string, string | Buffer>): string {
  made += 1;
  const dir = join(work, `pkg-${made}`);
  mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries(members)) {
    writeFileSync(join(dir, name), body);
  }
  const out = join(work, `kroma-${made}.spk`);
  execFileSync('tar', ['-cf', out, '-C', dir, ...Object.keys(members)]);
  return out;
}

const INFO = [
  'package="kroma"',
  'version="0.1.35-1"',
  'displayname="KROMA"',
  'description="Your media, your server."',
  'arch="x86_64"',
  'os_min_ver="7.0-40000"',
].join('\n');

describe('parseInfo', () => {
  it('reads quoted and unquoted values alike', () => {
    expect(parseInfo('package="kroma"\nversion=0.1.35')).toEqual({
      package: 'kroma',
      version: '0.1.35',
    });
  });

  it('keeps an `=` that belongs to the value', () => {
    expect(parseInfo('description="a=b=c"').description).toBe('a=b=c');
  });

  it('keeps spaces and punctuation inside a quoted value', () => {
    expect(parseInfo(INFO).description).toBe('Your media, your server.');
  });

  it('strips only the OUTER quotes', () => {
    expect(parseInfo('desc="say \\"hi\\""').desc).toBe('say \\"hi\\"');
  });

  it('skips blank lines, comments and anything unparseable', () => {
    const info = ['', '# a comment', 'not a pair', 'version=1', '   '].join('\n');
    expect(parseInfo(info)).toEqual({ version: '1' });
  });

  it('lets a later line win, the way a shell-style file reads', () => {
    expect(parseInfo('version=1\nversion=2').version).toBe('2');
  });

  it('reads an empty value as empty rather than dropping the key', () => {
    expect(parseInfo('description=')).toEqual({ description: '' });
  });

  it('is empty for an empty file', () => {
    expect(parseInfo('')).toEqual({});
  });
});

describe('extractFromSpk', () => {
  it('reads a member straight out of the archive', () => {
    const path = spk({ INFO, 'PACKAGE_ICON.PNG': 'icon-bytes' });
    expect(extractFromSpk(path, 'INFO').toString('utf8')).toContain('version="0.1.35-1"');
  });

  it('returns the member’s exact bytes, not text', () => {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);
    const path = spk({ INFO, 'PACKAGE_ICON.PNG': bytes });
    expect([...extractFromSpk(path, 'PACKAGE_ICON.PNG')]).toEqual([...bytes]);
  });

  it('throws for a member that is not there', () => {
    const path = spk({ INFO });
    expect(() => extractFromSpk(path, 'NOPE')).toThrow();
  });
});

describe('extractIcon', () => {
  it('prefers the 256px icon', () => {
    const path = spk({
      INFO,
      'PACKAGE_ICON.PNG': 'small',
      'PACKAGE_ICON_256.PNG': 'large',
    });
    // DSM draws it at 256.
    expect(extractIcon(path).toString('utf8')).toBe('large');
  });

  it('falls back to the plain icon when there is no 256', () => {
    const path = spk({ INFO, 'PACKAGE_ICON.PNG': 'small' });
    expect(extractIcon(path).toString('utf8')).toBe('small');
  });

  it('throws when the package has no icon at all', () => {
    const path = spk({ INFO });
    expect(() => extractIcon(path)).toThrow();
  });
});

describe('readSpkInfo', () => {
  it('reports what the package says about itself', () => {
    const path = spk({ INFO });
    expect(readSpkInfo(path)).toMatchObject({
      package: 'kroma',
      version: '0.1.35-1',
      dname: 'KROMA',
      desc: 'Your media, your server.',
      arch: 'x86_64',
      firmware: '7.0-40000',
    });
  });

  it('reports the size and md5 of the FILE DSM will download', () => {
    const path = spk({ INFO });
    const bytes = readFileSync(path);
    const info = readSpkInfo(path);
    expect(info.size).toBe(bytes.byteLength);
    expect(info.md5).toBe(createHash('md5').update(bytes).digest('hex'));
  });

  it('refuses a package with no version', () => {
    const path = spk({ INFO: 'package="kroma"' });
    expect(() => readSpkInfo(path)).toThrow(/version/i);
  });

  it('names the offending file when it refuses', () => {
    const path = spk({ INFO: 'package="kroma"' });
    expect(() => readSpkInfo(path)).toThrow(new RegExp(path.replaceAll('/', '\\/')));
  });

  it('fills in the defaults for everything else', () => {
    const path = spk({ INFO: 'version="0.1.35-1"' });
    expect(readSpkInfo(path)).toMatchObject({
      package: 'kroma',
      dname: 'KROMA',
      desc: '',
      arch: 'x86_64',
      firmware: '7.0-40000',
    });
  });

  it('does not let an empty value defeat a default', () => {
    const path = spk({ INFO: 'version="0.1.35-1"\narch=\ndisplayname=' });
    const info = readSpkInfo(path);
    expect(info.arch).toBe('x86_64');
    expect(info.dname).toBe('KROMA');
  });
});
