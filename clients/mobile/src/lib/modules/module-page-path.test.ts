import { describe, expect, it } from 'vitest';
import { modulePagePath } from './module-page-path';

describe('the module page a route names', () => {
  it.each([
    ['none', undefined, ''],
    ['one segment', 'notes', 'notes'],
    ['a deeper page', ['notes', 'archive'], 'notes/archive'],
  ])('is read from %s', (_what, segments, path) => {
    expect(modulePagePath(segments)).toBe(path);
  });
});
