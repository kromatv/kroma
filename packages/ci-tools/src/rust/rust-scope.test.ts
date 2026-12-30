import { describe, expect, it } from 'vitest';
import { scope, testPart } from './rust-scope';

describe('which packages a Rust run reaches', () => {
  it('takes the whole server workspace when no part is asked for', () => {
    expect(scope()).toEqual(['--workspace']);
  });

  it('gives the crates that repackage films and the ones that run components a part each', () => {
    const media = scope('media');
    const host = scope('host');

    expect(media).toEqual([
      '-p',
      'kroma-media',
      '-p',
      'kv1',
      '-p',
      'kv1-sound',
      '-p',
      'kv1-shrink',
      '-p',
      'kv1-subtitles',
    ]);
    expect(host).toContain('kroma-module-supervisor');
    expect(host.filter((arg) => arg === '-p')).toHaveLength(4);
  });

  it('leaves the tests of those crates out of the rest, and keeps their code in its report', () => {
    const core = scope('core');

    const flags = new Set(core.filter((arg) => arg.startsWith('-')));
    const left = core.filter((arg) => !arg.startsWith('-'));

    expect([...flags]).toEqual(['--workspace', '--exclude-from-test']);
    expect(left).toEqual([...scope('media'), ...scope('host')].filter((arg) => arg !== '-p'));
  });
});

describe('the part a run is asked for', () => {
  it('reads each part and the absence of one', () => {
    expect(testPart('core')).toBe('core');
    expect(testPart('media')).toBe('media');
    expect(testPart('host')).toBe('host');
    expect(testPart(undefined)).toBeUndefined();
  });

  it('refuses a part it does not know', () => {
    expect(() => testPart('clippy')).toThrow("not 'clippy'");
  });
});
