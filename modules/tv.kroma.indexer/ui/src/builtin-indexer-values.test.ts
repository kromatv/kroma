import { describe, expect, it } from 'vitest';
import type { IndexerDefinitionSettingView } from './api.gen';
import { bodyOf, defaultsOf, isFormField, startingFrom } from './builtin-indexer-values';
import { BUILTIN_INDEXER, DEFINITION } from './indexer.fixture';

function setting(
  fields: Partial<IndexerDefinitionSettingView> & Pick<IndexerDefinitionSettingView, 'name'>,
): IndexerDefinitionSettingView {
  return { kind: 'text', label: fields.name, options: [], ...fields };
}

const DETAIL = { ...DEFINITION, links: ['https://yts.example/', 'https://yts.mirror/'] };

describe('the first values of a built-in indexer form', () => {
  it('starts a new indexer on the definition first link with movies and TV', () => {
    expect(startingFrom(DETAIL, null)).toEqual({
      baseUrl: 'https://yts.example/',
      ranking: { cats: '2000, 5000', priority: '0' },
      kept: [],
    });
  });

  it('starts a new indexer with no link when the definition names none', () => {
    expect(startingFrom({ ...DETAIL, links: [] }, null).baseUrl).toBe('');
  });

  it('starts an edit from what the indexer already holds', () => {
    expect(startingFrom(DETAIL, BUILTIN_INDEXER)).toEqual({
      baseUrl: 'https://yts.mirror/',
      ranking: { cats: '2000, 5070', priority: '3' },
      kept: ['apikey'],
    });
  });
});

describe('what a built-in indexer form saves', () => {
  it('sends the trimmed link, the parsed categories and the priority', () => {
    const body = bodyOf({
      baseUrl: '  https://yts.example/ ',
      ranking: { cats: '2000, 5000', priority: '7' },
      settings: { apikey: 'k' },
    });

    expect(body).toEqual({
      url: 'https://yts.example/',
      categories: [2000, 5000],
      priority: 7,
      kind: 'builtin',
      settings: { apikey: 'k' },
    });
  });

  it('sends no link when the field holds only spaces', () => {
    expect(bodyOf({ baseUrl: '   ', ranking: { cats: '', priority: '' }, settings: {} }).url).toBe(
      null,
    );
  });

  it('saves a priority that is not a number as 0', () => {
    expect(
      bodyOf({ baseUrl: 'x', ranking: { cats: '', priority: 'high' }, settings: {} }).priority,
    ).toBe(0);
  });
});

describe('the defaults of a definition settings', () => {
  it('keeps the default a setting declares', () => {
    const detail = { ...DETAIL, settings: [setting({ name: 'sort', default: 'seeders' })] };

    expect(defaultsOf(detail)).toEqual({ sort: 'seeders' });
  });

  it('turns a checkbox without a default off and leaves any other field empty', () => {
    const detail = {
      ...DETAIL,
      settings: [setting({ name: 'freeleech', kind: 'checkbox' }), setting({ name: 'apikey' })],
    };

    expect(defaultsOf(detail)).toEqual({ freeleech: 'false', apikey: '' });
  });

  it('leaves out the text-only info settings', () => {
    const detail = { ...DETAIL, settings: [setting({ name: 'about', kind: 'info_cookie' })] };

    expect(defaultsOf(detail)).toEqual({});
  });
});

describe('a form field of a definition', () => {
  it('is any setting but an info one', () => {
    expect([setting({ name: 'a' }), setting({ name: 'b', kind: 'info' })].map(isFormField)).toEqual(
      [true, false],
    );
  });
});
