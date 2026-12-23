import { describe, expect, it } from 'vitest';
import { queryTerms, readText } from './text-words';

const words = (text: string) => readText(text).words.map((word) => word.text);

describe('readText', () => {
  it('lower-cases the text and takes its accents off', () => {
    expect(readText('Été').words).toEqual([{ text: 'ete', at: [0, 1, 2] }]);
  });

  it('cuts the words at the separators and says where each letter comes from', () => {
    expect(readText('Mises à jour')).toEqual({
      size: 12,
      words: [
        { text: 'mises', at: [0, 1, 2, 3, 4] },
        { text: 'a', at: [6] },
        { text: 'jour', at: [8, 9, 10, 11] },
      ],
    });
  });

  it('says of every letter of one character that it comes from there', () => {
    const { size, words: read } = readText('한 가🎬');

    expect(size).toBe(3 + 1 + 2 + 2);
    expect(read.map(({ at }) => at)).toEqual([
      [0, 0, 0],
      [2, 2, 3, 3],
    ]);
  });

  it('passes over an accent that stands on nothing', () => {
    expect(readText('un \u0301 film').words.map(({ text }) => text)).toEqual(['un', 'film']);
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
