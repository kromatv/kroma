import { describe, expect, it } from 'vitest';
import { scope, testPart } from './rust-scope';

describe('which packages a Rust run reaches', () => {
  it('takes the whole server workspace when no part is asked for', () => {
    expect(scope()).toEqual(['--workspace']);
  });

  it('splits it into the crates that run components and every other one', () => {
    const host = scope('host');
    const core = scope('core');

    expect(host).toContain('kroma-module-supervisor');
    expect(host.filter((arg) => arg === '-p')).toHaveLength(4);
    expect(core.slice(0, 1)).toEqual(['--workspace']);
    expect(core.filter((arg) => arg !== '--workspace' && arg !== '--exclude')).toEqual(
      host.filter((arg) => arg !== '-p'),
    );
  });
});

describe('the part a run is asked for', () => {
  it('reads the two parts and the absence of one', () => {
    expect(testPart('core')).toBe('core');
    expect(testPart('host')).toBe('host');
    expect(testPart(undefined)).toBeUndefined();
  });

  it('refuses a part it does not know', () => {
    expect(() => testPart('clippy')).toThrow("not 'clippy'");
  });
});
