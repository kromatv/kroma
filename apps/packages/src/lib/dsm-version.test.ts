import { describe, expect, it } from 'vitest';
import { cmpDsmVersion, dsmVersion, versionFromSpkName } from './dsm-version';

describe('versionFromSpkName', () => {
  it('extracts version-build from a kroma spk name', () => {
    expect(versionFromSpkName('kroma-0.1.25-3439372-x86_64.spk')).toBe('0.1.25-3439372');
  });

  it('parses a pre-rebrand luma spk name (prefix-agnostic)', () => {
    expect(versionFromSpkName('luma-1.0.0-deadbee-x64.spk')).toBe('1.0.0-deadbee');
  });

  it('falls back to the name minus .spk when the pattern does not match', () => {
    expect(versionFromSpkName('weird.spk')).toBe('weird');
    // Uppercase prefix does not match [a-z]+, so it falls back too.
    expect(versionFromSpkName('KROMA-1.0-x64.spk')).toBe('KROMA-1.0-x64');
  });
});

describe('cmpDsmVersion', () => {
  it('orders by dotted feature segments numerically', () => {
    expect(cmpDsmVersion('1.2.0', '1.10.0')).toBeLessThan(0);
    expect(cmpDsmVersion('2.0.0', '1.9.9')).toBeGreaterThan(0);
  });

  it('compares the build suffix when the feature version ties', () => {
    expect(cmpDsmVersion('0.1.25-3439372', '0.1.25-3439300')).toBeGreaterThan(0);
    expect(cmpDsmVersion('0.1.25-100', '0.1.25-100')).toBe(0);
  });

  it('treats a missing build as 0 and missing segments as 0', () => {
    expect(cmpDsmVersion('1.0', '1.0.0')).toBe(0);
    expect(cmpDsmVersion('1.0.1', '1.0')).toBeGreaterThan(0);
  });

  it('reads what follows a leading dash as the build', () => {
    expect(cmpDsmVersion('-5', '0')).toBeGreaterThan(0);
  });

  it('tolerates non-numeric segments as 0', () => {
    expect(cmpDsmVersion('x.y', 'a.b')).toBe(0);
  });
});

describe('dsmVersion', () => {
  it('leaves a conventional 3-segment version untouched', () => {
    expect(dsmVersion('0.1.31-3447024')).toBe('0.1.31-3447024');
  });

  // The bug this shape exists to prevent: build.sh stamped INFO one way while
  // the catalog advertised another, so the installed version outranked
  // everything on offer and no Update button ever appeared. What build.sh
  // writes has to reach the catalog untouched.
  it('hands back what build.sh stamps, so INFO and the catalog agree', () => {
    for (const stamped of ['0.1.38.3482844', '0.1.38.3482771', '1.0.0.1']) {
      expect(dsmVersion(stamped)).toBe(stamped);
    }
  });

  it('offers an update over an install of the same X.Y.Z, with no version bump', () => {
    expect(cmpDsmVersion(dsmVersion('0.1.38.3482844'), '0.1.38.3480473')).toBeGreaterThan(0);
  });

  it('drops the redundant suffix of the older doubly-stamped X.Y.Z.BUILD-BUILD', () => {
    expect(dsmVersion('0.1.31.3447024-3447024')).toBe('0.1.31.3447024');
    expect(dsmVersion('0.1.36.3461233-3461233')).toBe(dsmVersion('0.1.36.3461233'));
  });

  it('handles a build-less and a short version', () => {
    expect(dsmVersion('1.2.3')).toBe('1.2.3');
    expect(dsmVersion('23.10-3')).toBe('23.10-3');
  });

  it('advertises no build where the dash is followed by another', () => {
    expect(dsmVersion('1.2.3--5')).toBe('1.2.3');
  });

  it('takes the first dashed segment of a canary, not the rest of the string', () => {
    expect(dsmVersion('1.2.3-canary-20260811')).toBe('1.2.3-canary');
  });
});
