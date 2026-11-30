import { describe, expect, it } from 'vitest';
import { packageArch, spkArch } from './arch';

describe('spkArch', () => {
  it('reads aarch64 off an ARM package name', () => {
    expect(spkArch('kroma-0.1.39.3636657-aarch64.spk')).toBe('aarch64');
  });

  it('takes every other name for the x86_64 package, the older ones included', () => {
    expect(spkArch('kroma-0.1.39.3636657-x86_64.spk')).toBe('x86_64');
    expect(spkArch('luma-1.0.0-deadbee-x64.spk')).toBe('x86_64');
    expect(spkArch('kroma.spk')).toBe('x86_64');
  });
});

describe('packageArch', () => {
  it('gives the x86_64 package to a request that reports no arch', () => {
    expect(packageArch(null)).toBe('x86_64');
    expect(packageArch('')).toBe('x86_64');
  });

  it('gives the x86_64 package to an Intel or AMD platform, and to noarch', () => {
    expect(packageArch('x86_64')).toBe('x86_64');
    expect(packageArch('X64')).toBe('x86_64');
    expect(packageArch('apollolake')).toBe('x86_64');
    expect(packageArch('EPYC7002')).toBe('x86_64');
    expect(packageArch('noarch')).toBe('x86_64');
  });

  it('gives the aarch64 package to an armv8 platform', () => {
    expect(packageArch('rtd1296')).toBe('aarch64');
    expect(packageArch('RTD1619B')).toBe('aarch64');
    expect(packageArch('armada37xx')).toBe('aarch64');
    expect(packageArch('armv8')).toBe('aarch64');
  });

  it('gives nothing to a platform no package is built for', () => {
    expect(packageArch('armada38x')).toBeNull();
    expect(packageArch('armv7')).toBeNull();
    expect(packageArch('evansport')).toBeNull();
  });
});
