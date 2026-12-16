// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { modulePlaces, placeLabel } from '#admin/shared/module-permissions/module-places';
import { englishT } from '#admin/shared/module-permissions/module-permissions.fixture';

const NAMES = new Map([['tv.kroma.torrents', 'Torrents']]);
const words = { t: englishT(), nameOf: (id: string) => NAMES.get(id) };

const labels = (source: Parameters<typeof modulePlaces>[0]) =>
  modulePlaces(source, words).map(({ label }) => label);

describe('modulePlaces', () => {
  it('names each place in the order an admin meets them', () => {
    const source = {
      ui: {
        'x.acme.later': [{ id: 'later' }],
        'tv.kroma.torrents/client.settings': [{ id: 'fields' }],
        'library.upgrades': [{ id: 'upgrades' }],
        'episode.actions': [{ id: 'find' }],
        'title.actions': [{ id: 'find' }],
      },
      contributes: [{ point: 'acquisition' }, { point: 'home-row', id: 'airing' }],
    };

    expect(labels(source)).toEqual([
      'Rows on the home page',
      'More menu of a film or show',
      'More menu of an episode',
      '“To improve” tab, in Library',
      'Torrents page',
      'Another place: x.acme.later',
    ]);
  });

  it('keys each place by its slot, and the home rows by their point', () => {
    const source = {
      ui: { 'requests.detail': [{ id: 'search' }] },
      contributes: [{ point: 'home-row' }],
    };

    const keys = modulePlaces(source, words).map(({ key }) => key);

    expect(keys).toEqual(['home-row', 'requests.detail']);
  });

  it('says once the home rows a module adds under several contributions', () => {
    const source = {
      contributes: [
        { point: 'home-row', id: 'a' },
        { point: 'home-row', id: 'b' },
      ],
    };

    expect(labels(source)).toEqual(['Rows on the home page']);
  });

  it('says once two pages of the same module', () => {
    const source = {
      ui: { 'tv.kroma.torrents/client.settings': [], 'tv.kroma.torrents/client.status': [] },
    };

    expect(labels(source)).toEqual(['Torrents page']);
  });

  it('finds no place for a module that answers points but fills none', () => {
    expect(labels({ ui: {}, contributes: [{ point: 'acquisition' }] })).toEqual([]);
  });

  it('finds no place for a module that does not say', () => {
    expect(labels({ ui: null, contributes: null })).toEqual([]);
  });
});

describe('placeLabel', () => {
  it('names every place the core opens for a panel', () => {
    const slots = [
      'requests.detail',
      'requests.episode.progress',
      'monitoring.detail',
      'monitoring.search',
    ];

    expect(slots.map((slot) => placeLabel(slot, words))).toEqual([
      'Request details, in Requests',
      'Episodes of a request, in Requests',
      'Title page, in Library',
      'Search buttons, in Library',
    ]);
  });

  it('names a page of a module it does not know by that module’s id', () => {
    expect(placeLabel('x.acme.vault/panel', words)).toBe('x.acme.vault page');
  });
});
