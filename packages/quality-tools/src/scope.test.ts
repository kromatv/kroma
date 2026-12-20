import { describe, expect, it } from 'vitest';
import { parseGateScope, parseMutationScope, parseScope } from './scope';

describe('parseScope', () => {
  it('covers everything when given nothing', () => {
    expect(parseScope([])).toEqual({ paths: [], lcov: [] });
  });

  it('reads paths and every --lcov report', () => {
    expect(parseScope(['packages/core', '--lcov', 'a.info', 'server', '--lcov=b.info'])).toEqual({
      paths: ['packages/core', 'server'],
      lcov: ['a.info', 'b.info'],
    });
  });

  it('refuses a flag it does not know', () => {
    expect(() => parseScope(['--threshold', '30'])).toThrow();
  });
});

describe('parseGateScope', () => {
  it('measures against origin/main when no base is named', () => {
    expect(parseGateScope([])).toEqual({ base: 'origin/main', lcov: [] });
  });

  it('reads the base and every --lcov report', () => {
    expect(parseGateScope(['--base', 'origin/release', '--lcov', 'a.info'])).toEqual({
      base: 'origin/release',
      lcov: ['a.info'],
    });
  });

  it('refuses a path, since the gate judges the whole change', () => {
    expect(() => parseGateScope(['packages/core'])).toThrow();
  });
});

describe('parseMutationScope', () => {
  it('reads the paths before the first option and hands every later argument on', () => {
    expect(parseMutationScope(['packages/core', 'server', '--max-workers', '2'])).toEqual({
      paths: ['packages/core', 'server'],
      changed: false,
      base: 'origin/main',
      extra: ['--max-workers', '2'],
    });
  });

  it('reads --changed against origin/main, or against the named base', () => {
    expect(parseMutationScope(['--changed', '--mutate-all'])).toEqual({
      paths: [],
      changed: true,
      base: 'origin/main',
      extra: ['--mutate-all'],
    });
    expect(parseMutationScope(['--changed', '--base', 'abc123', '--verbose'])).toMatchObject({
      changed: true,
      base: 'abc123',
      extra: ['--verbose'],
    });
  });

  it('takes an option with a value after --changed for mutator, not for the base', () => {
    expect(parseMutationScope(['--changed', '--max-workers', '2'])).toMatchObject({
      base: 'origin/main',
      extra: ['--max-workers', '2'],
    });
  });

  it('refuses a run with neither a path nor --changed', () => {
    expect(() => parseMutationScope([])).toThrow(/usage/);
    expect(() => parseMutationScope(['--mutate-all'])).toThrow(/usage/);
  });
});
