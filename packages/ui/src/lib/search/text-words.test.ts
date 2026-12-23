import { describe, expect, it } from 'vitest';
import { queryTerms, readText } from './text-words';

const words = (text: string) => readText(text).words.map((word) => word.text);

describe('readText', () => {
  it('lower-cases the text and takes its accents off, one entry per character', () => {
    const read = readText('Été');

    expect(read.chars).toEqual(['É', 't', 'é']);
    expect(read.folded).toEqual(['e', 't', 'e']);
  });

  it('cuts the words at the separators and says where each one starts', () => {
    expect(readText('Mises à jour').words).toEqual([
      { text: 'mises', start: 0 },
      { text: 'a', start: 6 },
      { text: 'jour', start: 8 },
    ]);
  });

  it('cuts a name at a capital, but not a run of them', () => {
    expect(words('IconButton')).toEqual(['icon', 'button']);
    expect(words('HDMIPort')).toEqual(['hdmiport']);
  });

  it('finds no word in a text made of separators', () => {
    expect(words(' - ')).toEqual([]);
  });
});

describe('queryTerms', () => {
  it('reads the words of a query with no case, no accent and no separator', () => {
    expect(queryTerms('  Mises-à  JOUR ')).toEqual(['mises', 'a', 'jour']);
  });

  it('reads nothing in a query of separators', () => {
    expect(queryTerms(' ./ ')).toEqual([]);
  });
});
