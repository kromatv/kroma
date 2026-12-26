import type { Catalog } from '@kromatv/i18n/model';
import { describe, expect, it } from 'vitest';
import { baseOf, folderFileOf, inserted, inSourceOrder, sourceOf } from './source.ts';

const source = sourceOf(
  'en',
  new Map<string, Catalog>([
    [
      'nav',
      { 'nav.home': 'Home', 'nav.count_one': 'One', 'nav.count_other': 'Many', 'nav.back': 'Back' },
    ],
    ['admin/users', { 'admin.invites': '{count} invitations' }],
  ]),
);

describe('inSourceOrder', () => {
  it('puts a form only the translation has after its base, and keys the source lacks last, by name', () => {
    const catalog = {
      'zz.extra': 'z',
      'nav.back': 'Retour',
      'nav.count_many': 'm',
      'aa.extra': 'a',
      'nav.home': 'Accueil',
      'zz.last': 'z',
    };

    expect(Object.keys(inSourceOrder(catalog, source))).toEqual([
      'nav.home',
      'nav.count_many',
      'nav.back',
      'aa.extra',
      'zz.extra',
      'zz.last',
    ]);
  });
});

describe('baseOf', () => {
  it('answers a message itself, a plural form its base, and anything else nothing', () => {
    expect([
      baseOf(source, 'nav.home'),
      baseOf(source, 'nav.count_few'),
      baseOf(source, 'nav.gone'),
    ]).toEqual(['nav.home', 'nav.count', null]);
  });
});

describe('folderFileOf', () => {
  it('follows the file the source keeps a key in, and a new variant its base', () => {
    expect([
      folderFileOf(source, 'admin.invites'),
      folderFileOf(source, 'admin.invites_few'),
      folderFileOf(source, 'admin.unknown'),
    ]).toEqual(['admin/users', 'admin/users', 'admin']);
  });
});

describe('inserted', () => {
  it('adds a key where a file kept in key order would have it', () => {
    const catalog = { 'a.one': '1', 'c.three': '3' };

    expect(Object.keys(inserted(catalog, 'b.two', '2'))).toEqual(['a.one', 'b.two', 'c.three']);
  });

  it('adds a key that sorts last at the end', () => {
    expect(Object.keys(inserted({ 'a.one': '1' }, 'z.last', 'z'))).toEqual(['a.one', 'z.last']);
  });
});
