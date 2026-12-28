import { describe, expect, it } from 'vitest';
import { isAfter, notesIn, unexplained } from './notes';
import type { Break } from './refusals';

const lost = (...about: string[]): Break => ({
  entry: '@kromatv/ui/kit',
  name: 'Card',
  about,
  says: 'is gone',
});

const NOTES = [
  '# What breaks',
  '',
  'Read `intro` first.',
  '',
  '## 0.2.0',
  '',
  'Write `styles()` instead of `states`:',
  '',
  '```tsx',
  '<Card gap={8} />;',
  '```',
  '',
  'The tone is gone.',
  '',
  '## 0.1.10',
  '',
  '`old` is gone.',
  '',
].join('\n');

describe('isAfter', () => {
  it('compares each number of a release', () => {
    expect(isAfter('0.1.10', '0.1.9')).toBe(true);
    expect(isAfter('0.2.0', '0.1.41')).toBe(true);
    expect(isAfter('0.1.9', '0.1.10')).toBe(false);
    expect(isAfter('0.1.9', '0.1.9')).toBe(false);
  });
});

describe('notesIn', () => {
  it('reads one note a release, without the introduction', () => {
    const notes = notesIn(NOTES);

    expect(notes.map(({ version }) => version)).toEqual(['0.2.0', '0.1.10']);
    expect(notes[1]?.text).toBe('`old` is gone.');
  });
});

const left = (breaks: Break[], released: string) =>
  unexplained(breaks, notesIn(NOTES), released).map(({ about }) => about.join('+'));

describe('unexplained', () => {
  it('takes a name written as code, in a line or in an example', () => {
    expect(left([lost('states'), lost('gap'), lost('tone')], '0.1.41')).toEqual(['tone']);
  });

  it('wants every name of a break', () => {
    expect(left([lost('states', 'gap'), lost('states', 'size')], '0.1.41')).toEqual([
      'states+size',
    ]);
  });

  it('reads only the notes later than the release compared with', () => {
    expect(left([lost('old')], '0.1.9')).toEqual([]);
    expect(left([lost('old')], '0.1.10')).toEqual(['old']);
  });
});
