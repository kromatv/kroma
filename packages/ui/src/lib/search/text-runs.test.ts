import { describe, expect, it } from 'vitest';
import { matchText } from './text-match';
import { textRuns } from './text-runs';

describe('textRuns', () => {
  it('keeps every letter of the text, in order', () => {
    const runs = textRuns('Réseau', matchText('Réseau', 'sea'));

    expect(runs.map((run) => run.text).join('')).toBe('Réseau');
    expect(runs.map((run) => run.hit)).toEqual([false, true, false]);
  });

  it('says where each stretch starts', () => {
    expect(textRuns('Réseau', matchText('Réseau', 'sea')).map((run) => run.at)).toEqual([0, 2, 5]);
  });

  it('draws no empty stretch around a match that starts or ends the text', () => {
    expect(textRuns('Réseau', matchText('Réseau', 'res'))).toEqual([
      { text: 'Rés', hit: true, at: 0 },
      { text: 'eau', hit: false, at: 3 },
    ]);
    expect(textRuns('Réseau', matchText('Réseau', 'reseau'))).toEqual([
      { text: 'Réseau', hit: true, at: 0 },
    ]);
  });

  it('leaves the text whole with no match', () => {
    expect(textRuns('Réseau', null)).toEqual([{ text: 'Réseau', hit: false, at: 0 }]);
  });
});
