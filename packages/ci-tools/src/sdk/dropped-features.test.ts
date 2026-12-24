import { describe, expect, it } from 'vitest';
import {
  featureWithout,
  lintsForDroppedFeatures,
  tableOf,
  withoutDroppedFeatures,
} from './dropped-features';

describe('featureWithout', () => {
  it('drops a feature that turns a dropped crate on', () => {
    expect(featureWithout('engine = ["dep:core", "storage"]', ['core'])).toBeNull();
  });

  it.each([
    ['first', 'f = ["core/x", "a"]'],
    ['last', 'f = ["a", "core/x"]'],
    ['optional', 'f = ["core?/x", "a"]'],
  ])('takes out the entry of a dropped crate named %s', (_, line) => {
    expect(featureWithout(line, ['core'])).toBe('f = ["a"]');
  });

  it('leaves a line that names no dropped crate as it was written', () => {
    const line = 'f = ["a", "score/x", ]';

    expect(featureWithout(line, ['core'])).toBe(line);
    expect(featureWithout(line, [])).toBe(line);
  });
});

describe('withoutDroppedFeatures', () => {
  it('takes a dropped feature out of the lists that turned it on', () => {
    const lines = ['[features]', 'default = ["engine", "engine-x"]', 'all = ["a", "engine"]'];

    expect(withoutDroppedFeatures(lines, ['engine'])).toEqual([
      '[features]',
      'default = ["engine-x"]',
      'all = ["a"]',
    ]);
  });

  it('leaves every other table alone', () => {
    const lines = ['x = ["engine"]', '[features]', '[package]', 'keywords = ["engine"]'];

    expect(withoutDroppedFeatures(lines, ['engine'])).toEqual(lines);
  });

  it('changes nothing when no feature was dropped', () => {
    const lines = ['[features]', 'f = ["a", ]'];

    expect(withoutDroppedFeatures(lines, [])).toEqual(lines);
  });
});

describe('tableOf', () => {
  it('names the table a header opens', () => {
    expect(tableOf('[dependencies]  ')).toBe('dependencies');
  });

  it.each(['name = "x"', 'x = [1]', '[[bin]]', '[a] # why'])('reads no table in %s', (line) => {
    expect(tableOf(line)).toBeNull();
  });
});

describe('lintsForDroppedFeatures', () => {
  it('allows the cfg of every feature that is gone', () => {
    expect(lintsForDroppedFeatures(['a', 'b'])).toEqual([
      '',
      '[lints.rust]',
      `unexpected_cfgs = { level = "allow", check-cfg = ['cfg(feature, values("a"))', 'cfg(feature, values("b"))'] }`,
    ]);
  });

  it('adds no table when nothing is gone', () => {
    expect(lintsForDroppedFeatures([])).toEqual([]);
  });
});
