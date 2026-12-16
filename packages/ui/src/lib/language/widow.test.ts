import { describe, expect, it } from 'vitest';
import { withoutWidow } from './widow';

describe('withoutWidow', () => {
  it('holds the last two words of a sentence together', () => {
    expect(withoutWidow('Add a title and you will find it here.')).toBe(
      'Add a title and you will find it here.',
    );
  });

  it('leaves the spaces before them alone', () => {
    expect(withoutWidow('vous le retrouverez ici.').split(' ')).toEqual([
      'vous',
      'le',
      'retrouverez ici.',
    ]);
  });

  it('leaves a text of two words alone', () => {
    expect(withoutWidow('No genres')).toBe('No genres');
  });

  it('leaves a text written without spaces alone', () => {
    expect(withoutWidow('マイリストは空です。')).toBe('マイリストは空です。');
  });
});
