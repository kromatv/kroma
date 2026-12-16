import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n/i18n';
import { seasonCaption, seasonLabel, seasonTitle } from './season-title';

const fr = createTranslator('fr');

describe('seasonTitle', () => {
  it('names a season by its own name, with its number beside it', () => {
    const named = seasonTitle(fr, { number: 1, name: "Livre 1 - L'eau" });

    expect(named).toEqual({ title: "Livre 1 - L'eau", number: 'Saison 1' });
  });

  it('names a season with no name of its own by its number', () => {
    const numbered = seasonTitle(fr, { number: 2, name: null });

    expect(numbered).toEqual({ title: 'Saison 2', number: null });
  });
});

describe('seasonLabel', () => {
  it("puts a season's number before its own name on one line", () => {
    const line = seasonLabel(fr, { number: 1, name: "Livre 1 - L'eau" });

    expect(line).toBe("Saison 1 · Livre 1 - L'eau");
  });

  it('writes a season with no name of its own as its number', () => {
    const line = seasonLabel(fr, { number: 3 });

    expect(line).toBe('Saison 3');
  });
});

describe('seasonCaption', () => {
  it('sets the number and the episode count under a season named on its own', () => {
    const caption = seasonCaption(fr, { number: 1, name: "Livre 1 - L'eau" }, 20);

    expect(caption).toEqual({ title: "Livre 1 - L'eau", overline: 'Saison 1 · 20 épisodes' });
  });

  it('sets the episode count alone under a season its number names', () => {
    const caption = seasonCaption(fr, { number: 2 }, 1);

    expect(caption).toEqual({ title: 'Saison 2', overline: '1 épisode' });
  });
});
