import { describe, expect, it } from 'vitest';
import { listed } from './listed-module.fixture';
import { featuredIn, shelfOf, shelvesOf } from './shelves';

describe('shelvesOf', () => {
  it('stands each module on the shelf of its category, by name, helpers last', () => {
    const shelves = shelvesOf([
      listed('scene', { name: 'A parser', category: 'downloads', library: true }),
      listed('torrents', { name: 'Torrents', category: 'downloads' }),
      listed('indexer', { name: 'Indexers', category: 'downloads' }),
      listed('lights', { name: 'Lights', category: 'playback' }),
    ]);

    expect(shelves.map(({ title, modules }) => [title, modules.map((m) => m.id)])).toEqual([
      ['Playback', ['lights']],
      ['Downloads', ['indexer', 'torrents', 'scene']],
    ]);
  });

  it.each([undefined, 'astrology'])(
    'keeps a module of category %s on the last shelf',
    (category) => {
      const shelves = shelvesOf([
        listed('notes', { category }),
        listed('vpn', { category: 'network' }),
      ]);

      expect(shelves.at(-1)?.modules.map((m) => m.id)).toEqual(['notes']);
      expect(shelfOf({ category }).title).toBe('More modules');
    },
  );
});

describe('featuredIn', () => {
  it('shows the first three a new server is offered, in that order', () => {
    const modules = ['vector', 'whisper', 'vpn', 'remote', 'mdns'].map((id) =>
      listed(`tv.kroma.${id}`),
    );

    expect(featuredIn(modules).map((m) => m.id)).toEqual([
      'tv.kroma.mdns',
      'tv.kroma.remote',
      'tv.kroma.whisper',
    ]);
  });

  it('is empty for a catalog that holds none of them', () => {
    expect(featuredIn([listed('dev.someone.notes')])).toEqual([]);
  });
});
