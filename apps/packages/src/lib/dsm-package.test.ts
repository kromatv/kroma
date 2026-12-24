import { describe, expect, it } from 'vitest';
import { toDsmPackage } from './dsm-package';
import { entry, info } from './entry.fixture';

describe('toDsmPackage', () => {
  it('fills defaults when there is no sidecar info', () => {
    const pkg = toDsmPackage(entry(), 'https://pkg.kroma.tv', 'kromatv/kroma');
    expect(pkg.package).toBe('kroma');
    expect(pkg.version).toBe('0.1.25-3439372');
    expect(pkg.dname).toBe('KROMA');
    expect(pkg.link).toBe('https://example/kroma.spk');
    expect(pkg.size).toBe(1048576); // falls back to entry spkSize
    expect(pkg.md5).toBeUndefined();
    expect(pkg.firmware).toBe('7.0-40000');
    // No `beta` field at all - DSM hides `beta:true` from a dynamic source.
    expect('beta' in pkg).toBe(false);
    expect(pkg.thumbnail).toEqual(['https://pkg.kroma.tv/icon.png']);
    expect(pkg.maintainer_url).toBe('https://github.com/kromatv/kroma');
    expect(pkg.changelog).toBe(entry().releaseUrl);
  });

  it('prefers sidecar fields and never emits a beta flag for a canary', () => {
    const pkg = toDsmPackage(
      entry({ info, channel: 'canary' }),
      'https://pkg.kroma.tv',
      'kromatv/kroma',
    );
    expect(pkg.version).toBe('0.1.25-3439372');
    expect(pkg.size).toBe(2097152); // sidecar size wins
    expect(pkg.md5).toBe('abc123');
    expect(pkg.desc).toBe('desc');
    expect('beta' in pkg).toBe(false);
  });

  it('hands on what the sidecar says, down to an empty text and a size of zero', () => {
    const blank = { package: '', dname: '', desc: '', firmware: '', size: 0 };

    const pkg = toDsmPackage(
      entry({ info: { ...info, ...blank } }),
      'https://pkg.kroma.tv',
      'kromatv/kroma',
    );

    expect(pkg).toMatchObject(blank);
  });

  it('claims no downloads', () => {
    expect(toDsmPackage(entry(), 'https://pkg.kroma.tv', 'kromatv/kroma')).toMatchObject({
      download_count: 0,
      recent_download_count: 0,
    });
  });
});
