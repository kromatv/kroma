import { describe, expect, it } from 'vitest';
import { matchText } from './text-match';
import { textRuns } from './text-runs';

const found = (text: string, query: string) =>
  textRuns(text, matchText(text, query))
    .filter((run) => run.hit)
    .map((run) => run.text);

const score = (text: string, query: string) => matchText(text, query)?.score ?? -1;

describe('matchText', () => {
  it('answers anything with nothing typed', () => {
    expect(matchText('Réseau', '   ')).toEqual({ score: 0, ranges: [] });
  });

  it('refuses a query whose letters are nowhere', () => {
    expect(matchText('Réseau', 'zzz')).toBeNull();
  });

  it('ignores case and accents on either side', () => {
    expect(score('Réseau', 'RESEAU')).toBe(score('Reseau', 'réseau'));
  });

  describe('how strong a reading is', () => {
    it('puts the whole text above a word in it', () => {
      expect(score('Films', 'films')).toBeGreaterThan(score('Mes films', 'films'));
    });

    it('puts the start of the text above a word later on', () => {
      expect(score('Films récents', 'film')).toBeGreaterThan(score('Mes films', 'film'));
    });

    it('puts a whole word above the start of one', () => {
      expect(score('Mes films', 'films')).toBeGreaterThan(score('Mes filmsx', 'films'));
    });

    it('puts the start of a word above the inside of one', () => {
      expect(score('Mes modules', 'mod')).toBeGreaterThan(score('Commodité', 'mod'));
    });

    it('puts the inside of a word above a typo', () => {
      expect(score('Commodule', 'module')).toBeGreaterThan(score('Modules', 'modlue'));
    });

    it('puts a typo above scattered letters', () => {
      expect(score('Modules', 'modlue')).toBeGreaterThan(score('Modules', 'mdls'));
    });

    it('gives each reading its own strength, and a little more for what it covers', () => {
      expect(score('Films', 'films')).toBe(320 + 12);
      expect(score('Filmer', 'film')).toBe(240 + 12 * (4 / 6));
      expect(score('Un film', 'film')).toBe(170 + 12 * (4 / 7));
      expect(score('Un filmeur', 'film')).toBe(130 + 12 * (4 / 7) + 12 * (4 / 10));
      expect(score('Un microfilm', 'film')).toBe(70 + 12 * (4 / 12));
      expect(score('Un film', 'fiml')).toBe(50 + 12 * (4 / 7));
      expect(score('Mises Jour', 'mj')).toBe(105 + 12 * (2 / 10));
      expect(score('Modules', 'mdls')).toBe(20 + 12 * (4 / 7) + 12 * (4 / 7));
      expect(score('Un pare-feu', 'refe')).toBe(70 + 12 * (4 / 11));
    });

    it('takes a second typo for a weaker reading than one', () => {
      expect(score('Bibliothèque', 'bibliothequ')).toBeGreaterThan(200);
      expect(score('La bibliothèque', 'biblotheque')).toBe(50 + 12 * (11 / 15));
      expect(score('La bibliothèque', 'biblotheqe')).toBe(40 + 12 * (10 / 15));
    });

    it('prefers the shorter text when the reading is the same', () => {
      expect(score('Films récents', 'film')).toBeGreaterThan(
        score('Films récents et anciens', 'film'),
      );
    });
  });

  describe('words', () => {
    it('takes words in any order', () => {
      expect(found('Mises à jour du serveur', 'serveur mises')).toEqual(['Mises', 'serveur']);
    });

    it('slightly prefers the order they are written in', () => {
      expect(score('Mises à jour', 'mises jour')).toBeGreaterThan(
        score('Mises à jour', 'jour mises'),
      );
    });

    it('takes the strongest word for each term, and the first of two alike', () => {
      expect(found('Filmer un film', 'un film')).toEqual(['un', 'film']);
      expect(matchText('Le film du film', 'film')?.ranges).toEqual([[3, 7]]);
    });

    it('scores several words at the mean of their readings', () => {
      expect(score('Mises à jour', 'mises jo')).toBe((170 + 130 + 6) / 2 + 12 * (7 / 12));
    });

    it('counts a term found inside a word among the others', () => {
      expect(score('Un microfilm', 'un film')).toBe((170 + 70) / 2 + 12 * (6 / 12));
    });

    it('says where in the text the start and the inside of a word were found', () => {
      expect(matchText('Un filmeur', 'film')?.ranges).toEqual([[3, 7]]);
      expect(matchText('Un microfilm', 'film')?.ranges).toEqual([[8, 12]]);
    });

    it('does not take a single letter from the inside of a word', () => {
      expect(matchText('Mises jour', 'mises u', { strict: true })).toBeNull();
    });

    it('takes a few points off words found out of order', () => {
      expect(score('Mises à jour', 'mises jour') - score('Mises à jour', 'jour mises')).toBe(6);
    });

    it('needs every word to land somewhere', () => {
      expect(matchText('Mises à jour', 'mises zzz')).toBeNull();
    });

    it('does not spend one word on two terms', () => {
      expect(matchText('Modules', 'mod mod')).toBeNull();
    });

    it('does not take an accented letter for the start of a word', () => {
      expect(found('Bibliothèque', 'bibliotheque')).toEqual(['Bibliothèque']);
    });

    it('splits a name on its capitals', () => {
      expect(found('IconButton', 'button')).toEqual(['Button']);
    });
  });

  describe('typos', () => {
    it('forgives two letters swapped', () => {
      expect(found('Réseau', 'resaeu')).toEqual(['Réseau']);
    });

    it('forgives a letter missing', () => {
      expect(found('Modules', 'modles')).toEqual(['Modules']);
    });

    it('forgives a letter too many', () => {
      expect(found('Modules', 'moduules')).toEqual(['Modules']);
    });

    it('forgives a letter wrong', () => {
      expect(found('Modules', 'modulez')).toEqual(['Modules']);
    });

    it('forgives a typo in a word still being typed', () => {
      expect(found('Rechercher', 'rechr')).toEqual(['Rechercher']);
    });

    it('does not read a short word as a longer one mistyped', () => {
      expect(matchText('Children', 'chip')).toBeNull();
    });

    it('forgives two in a long word', () => {
      expect(matchText('Bibliothèque', 'biblotheqeu')).not.toBeNull();
    });

    it('forgives one up to eight letters, two from nine', () => {
      expect(matchText('Le programme', 'progrma')).not.toBeNull();
      expect(matchText('Le catalogue', 'catlogeu')).toBeNull();
      expect(matchText('Le catalogues', 'catlogeus')).not.toBeNull();
    });

    it('does not forgive three, however long the word', () => {
      expect(matchText('Bibliothèque', 'bibloteqe', { strict: true })).toBeNull();
    });

    it('forgives none in a short word, where it would match nearly anything', () => {
      expect(matchText('Vue', 'vie')).toBeNull();
    });

    it('does not forgive the first letter', () => {
      expect(matchText('Modules', 'nodules')).toBeNull();
    });
  });

  describe('initials', () => {
    it('reads the first letter of each word', () => {
      expect(found('Mises à jour du serveur', 'mj')).toEqual(['M', 'j']);
    });

    it('skips a word that does not carry on the query', () => {
      expect(found('Mises à jour du serveur', 'mds')).toEqual(['M', 'd', 's']);
    });

    it('needs a word for every letter', () => {
      expect(found('Mises jour', 'mjs')).not.toEqual(['M', 'j']);
    });

    it('does not take a single letter for initials', () => {
      expect(score('Mises à jour', 'm')).toBeGreaterThan(0);
      expect(found('Mises à jour', 'm')).toEqual(['M']);
    });
  });

  describe('run together', () => {
    it('reaches across a separator', () => {
      expect(found('pare-feu', 'parefeu')).toEqual(['pare-feu']);
    });

    it('reads the letters across a separator as less than the start of the text', () => {
      expect(found('Un pare-feu', 'refe')).toEqual(['re-fe']);
    });

    it('takes separators in the query as optional', () => {
      expect(score('player-pause', 'player pause')).toBeGreaterThan(0);
    });
  });

  describe('scattered letters', () => {
    it('reaches a name that starts on the first letter', () => {
      expect(found('Modules', 'mdls')).toEqual(['M', 'd', 'l', 's']);
    });

    it('leaves two letters to a prefix or to initials, as they would match nearly anything', () => {
      expect(matchText('Historique de lecture', 'du')).toBeNull();
      expect(matchText('Découvrir', 'du')).toBeNull();
    });

    it('starts on the word that holds the letters closest together', () => {
      expect(matchText('Mad mxdxl', 'mdl')?.ranges).toEqual([
        [4, 5],
        [6, 7],
        [8, 9],
      ]);
    });

    it('takes the first of two words that hold the letters as close together', () => {
      expect(matchText('mxdxl mxdxl', 'mdl')?.ranges.at(0)).toEqual([0, 1]);
    });

    it('needs a letter of the text for each letter of the query', () => {
      expect(matchText('Mxdx', 'mdd')).toBeNull();
    });

    it('spreads over three times the length of the query and no more', () => {
      expect(matchText('mxxxdxxxl', 'mdl')).not.toBeNull();
      expect(matchText('mxxxdxxxxl', 'mdl')).toBeNull();
    });

    it('does not stretch across a whole sentence', () => {
      expect(matchText('Rechercher une mise à jour', 'reseau')).toBeNull();
    });

    it('does not start in the middle of a word and drag a stranger in', () => {
      expect(matchText('Tableau de bord', 'blade')).toBeNull();
    });
  });

  describe('strict', () => {
    it('still finds what the text contains', () => {
      expect(matchText('vpn pare-feu', 'vpn', { strict: true })).not.toBeNull();
    });

    it('still forgives a typo', () => {
      expect(matchText('firewall', 'firewal', { strict: true })).not.toBeNull();
    });

    it('refuses scattered letters', () => {
      expect(matchText('Découvrir', 'du', { strict: true })).toBeNull();
    });

    it('refuses initials', () => {
      expect(matchText('Mises à jour', 'mj', { strict: true })).toBeNull();
    });
  });

  describe('a character that takes several to write without its marks', () => {
    it('is drawn whole, wherever it stands in the text', () => {
      expect(found('한국 영화', '한국')).toEqual(['한국']);
      expect(found('한국 영화', '영화')).toEqual(['영화']);
      expect(found('한국영화', '국영')).toEqual(['국영']);
      expect(found('ガンダム', 'ダム')).toEqual(['ダム']);
    });

    it('is found while its last letter is still to come', () => {
      expect(found('한국 영화', '하')).toEqual(['한']);
    });

    it('is found with a letter wrong, or by the letters of the text in order', () => {
      expect(found('영화 바다', '바디')).toEqual(['바다']);
      expect(found('가나다라', '가다라')).toEqual(['가', '다라']);
    });

    it('covers no more of the text than it takes', () => {
      expect(score('한국', '한국')).toBe(320 + 12);
      expect(score('영화', '영')).toBe(240 + 12 * (3 / 5));
      expect(score('가나다라', '가다라')).toBe(20 + 12 * (3 / 4) + 12 * (6 / 8));
    });

    it('does not shift what comes after a picture', () => {
      expect(found('🎬 pare-feu', 'arefeu')).toEqual(['are-feu']);
      expect(found('🎬Films récents', 'réc')).toEqual(['réc']);
    });
  });
});
