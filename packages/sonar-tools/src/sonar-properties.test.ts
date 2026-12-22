import { describe, expect, it } from 'vitest';
import { items, patternsOf, properties } from './sonar-properties';

const TEXT = [
  '# the scanner',
  '',
  'sonar.projectKey = kroma',
  'sonar.exclusions=a/**,\\',
  '  b/*.ts,\\',
  '  c',
  'no value here',
  '=no key',
  'sonar.url=https://x.test/?a=b',
].join('\n');

describe('properties', () => {
  it('reads each key, and joins a value that runs over several lines', () => {
    expect([...properties(TEXT)]).toEqual([
      ['sonar.projectKey', 'kroma'],
      ['sonar.exclusions', 'a/**,b/*.ts,c'],
      ['sonar.url', 'https://x.test/?a=b'],
    ]);
  });

  it('reads a file with Windows line endings', () => {
    expect([...properties('a=1,\\\r\n  2\r\nb=3\r\n')]).toEqual([
      ['a', '1,2'],
      ['b', '3'],
    ]);
  });
});

describe('items', () => {
  it('drops the space around an item, and the empty ones', () => {
    expect(items(' a , ,b,')).toEqual(['a', 'b']);
    expect(items(undefined)).toEqual([]);
  });
});

describe('patternsOf', () => {
  it('reads a list past the comments between its lines', () => {
    const text = 'sonar.exclusions=a/**,\\\n  # why b\n  b/**,\\\n  c\nsonar.other=d';

    expect(patternsOf(text, 'sonar.exclusions')).toEqual(['a/**', 'b/**', 'c']);
  });

  it('takes the key whole, never one that only looks like it', () => {
    const text = 'xsonar.exclusions=a\nsonarxexclusions=b\nsonar.exclusions.more=c';

    expect(patternsOf(text, 'sonar.exclusions')).toEqual([]);
  });
});
