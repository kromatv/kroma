import { describe, expect, it } from 'vitest';
import { blobName, expectedBlobs, newestAttempts, parseShard, shardsFor } from './shard';

describe('parseShard', () => {
  it('reads a one-based index over a total', () => {
    expect(parseShard('2/4')).toEqual({ index: 2, total: 4 });
  });

  it('rejects a malformed or out-of-range shard', () => {
    expect(() => parseShard('2')).toThrow(/<index>\/<total>/);
    expect(() => parseShard('0/4')).toThrow(/out of range/);
    expect(() => parseShard('5/4')).toThrow(/out of range/);
    expect(() => parseShard('1/0')).toThrow(/out of range/);
  });
});

describe('shardsFor', () => {
  it.each([
    [0, 1],
    [300, 1],
    [301, 2],
    [1800, 6],
    [9000, 8],
  ])('shares %i test files over %i machine(s)', (count, machines) => {
    const tests = Array.from({ length: count }, (_, index) => `${index}.test.ts`);

    expect(shardsFor(tests)).toBe(machines);
  });

  it('shares the whole suite over eight', () => {
    expect(shardsFor('all')).toBe(8);
  });
});

describe('expectedBlobs', () => {
  it('names every report a run of shards leaves behind', () => {
    expect(expectedBlobs(3)).toEqual(['blob-1-3.json', 'blob-2-3.json', 'blob-3-3.json']);
    expect(blobName({ index: 2, total: 3 })).toBe('blob-2-3.json');
  });
});

describe('newestAttempts', () => {
  it('keeps the latest attempt of each shard, so a rerun replaces the report it reran', () => {
    const artifacts = [
      'vitest-blob-1-attempt-1',
      'vitest-blob-2-attempt-1',
      'vitest-blob-1-attempt-3',
      'vitest-blob-1-attempt-2',
      'coverage-js',
    ];

    expect(newestAttempts(artifacts)).toEqual([
      'vitest-blob-1-attempt-3',
      'vitest-blob-2-attempt-1',
    ]);
  });
});
